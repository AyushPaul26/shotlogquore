import { totalShots, type Counts } from "./canonical";

const DELTA = 0.01;

export function samplingBound(qubits: number, originalShots: number, replicaShots: number) {
  const term = 2 * (2 ** qubits * Math.LN2 + Math.log(2 / DELTA));
  return (Math.sqrt(term / originalShots) + Math.sqrt(term / replicaShots)) / 2;
}

function logGamma(x: number): number {
  const coefficients = [676.5203681218851, -1259.1392167224028, 771.3234287776531,
    -176.6150291621406, 12.5073432786869, -0.1385710952657201, 9.984369578019572e-6,
    1.5056327351493116e-7];
  const z = x - 1;
  const series = coefficients.reduce((sum, coefficient, index) => sum + coefficient / (z + index + 1), 0.9999999999998099);
  const t = z + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(series);
}

function chiSquareTail(statistic: number, degrees: number): number | null {
  if (!degrees) return null;
  if (!statistic) return 1;
  const shape = degrees / 2;
  const x = statistic / 2;
  const scale = Math.exp(shape * Math.log(x) - x - logGamma(shape));
  const tolerance = 1e-13;

  // Evaluate the regularized gamma functions on the side where each converges fastest.
  if (x < shape + 1) {
    let term = 1 / shape;
    let sum = term;
    for (let i = 1; i <= 10000; i++) {
      term *= x / (shape + i);
      sum += term;
      if (term <= sum * tolerance) return Math.max(0, Math.min(1, 1 - sum * scale));
    }
    return null;
  }

  const tiny = 1e-300;
  const safe = (value: number) => Math.abs(value) < tiny ? tiny : value;
  let b = x + 1 - shape;
  let c = 1 / tiny;
  let d = 1 / b;
  let fraction = d;
  for (let i = 1; i <= 10000; i++) {
    const numerator = i * (shape - i);
    b += 2;
    d = 1 / safe(b + numerator * d);
    c = safe(b + numerator / c);
    const factor = c * d;
    fraction *= factor;
    if (Math.abs(factor - 1) <= tolerance) return Math.max(0, Math.min(1, scale * fraction));
  }
  return null;
}

export function compareCounts(original: Counts, replica: Counts) {
  const originalShots = totalShots(original);
  const replicaShots = totalShots(replica);
  if (!originalShots || !replicaShots) throw new Error("Both files must have a positive total shot count.");
  const width = Object.keys(original)[0].length;
  if (Object.keys(replica)[0].length !== width) throw new Error("Both files must use bitstrings of the same length.");

  const cells = [...new Set([...Object.keys(original), ...Object.keys(replica)])].sort();
  const pooledShots = originalShots + replicaShots;
  const firstShare = originalShots / pooledShots;
  const secondShare = replicaShots / pooledShots;
  const groups: { first: number; second: number }[] = [];
  const sparse = { first: 0, second: 0 };
  let distance = 0;
  for (const cell of cells) {
    const first = original[cell] ?? 0;
    const second = replica[cell] ?? 0;
    const total = first + second;
    distance += Math.abs(first / originalShots - second / replicaShots);
    if (Math.min(total * firstShare, total * secondShare) >= 5) groups.push({ first, second });
    else { sparse.first += first; sparse.second += second; }
  }
  if (sparse.first || sparse.second) {
    if (Math.min(firstShare, secondShare) * (sparse.first + sparse.second) >= 5) groups.push(sparse);
    else if (groups.length) {
      // Keep all observations when the combined rare outcomes still fall below five.
      groups[0].first += sparse.first;
      groups[0].second += sparse.second;
    }
  }

  const statistic = groups.reduce((sum, { first, second }) => {
    const expectedFirst = (first + second) * firstShare;
    const expectedSecond = (first + second) * secondShare;
    return sum + (first - expectedFirst) ** 2 / expectedFirst + (second - expectedSecond) ** 2 / expectedSecond;
  }, 0);
  const tvd = Math.min(1, distance / 2);
  const bound = samplingBound(width, originalShots, replicaShots);
  const p = groups.length > 1 ? chiSquareTail(statistic, groups.length - 1) : null;
  const verdict: "Cannot certify" | "Consistent" | "Inconsistent" | "Inconclusive" =
    bound >= 1 ? "Cannot certify" : tvd <= bound ? "Consistent" : p !== null && p < DELTA ? "Inconsistent" : "Inconclusive";
  return { tvd, bound, p, verdict, originalShots, replicaShots };
}
