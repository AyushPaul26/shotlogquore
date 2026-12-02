import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { samplingBound } from "../lib/agreement";

const minPower = 7;
const maxPower = 14;
const chartInset = { left: 45, right: 18, top: 12, bottom: 26 };
const axisLabels = [[7, "128"], [9, "512"], [11, "2k"], [13, "8k"], [14, "16k"]] as const;

function boundAt(qubits: number, power: number) {
  const shots = 2 ** power;
  return samplingBound(qubits, shots, shots);
}

function drawPrecision(canvas: HTMLCanvasElement, qubits: number, power: number) {
  const ctx = canvas.getContext("2d");
  const { width, height } = canvas.getBoundingClientRect();
  if (!ctx || !width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.scale(scale, scale);

  const { left, right, top, bottom } = chartInset;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const chartBottom = top + chartHeight;
  const maxBound = Math.ceil(boundAt(qubits, minPower) * 5) / 5;
  const x = (p: number) => left + (p - minPower) / (maxPower - minPower) * chartWidth;
  const y = (value: number) => chartBottom - value / maxBound * chartHeight;
  const colors = getComputedStyle(canvas);
  const color = (name: string) => colors.getPropertyValue(name).trim();

  ctx.font = "11px ui-monospace, monospace";
  ctx.fillStyle = color("--muted");
  ctx.strokeStyle = color("--line");
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.beginPath();
  for (let tick = 0; tick <= 4; tick++) {
    const value = maxBound * tick / 4;
    const row = y(value);
    ctx.moveTo(left, row);
    ctx.lineTo(width - right, row);
    ctx.fillText(`${Math.round(value * 100)}%`, left - 9, row);
  }
  ctx.textAlign = "center";
  for (const [value, label] of axisLabels) {
    const column = x(value);
    ctx.moveTo(column, top);
    ctx.lineTo(column, chartBottom);
    ctx.fillText(label, column, chartBottom + 16);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x(minPower), y(boundAt(qubits, minPower)));
  for (let i = 1; i <= 128; i++) {
    const p = minPower + (maxPower - minPower) * i / 128;
    ctx.lineTo(x(p), y(boundAt(qubits, p)));
  }
  ctx.strokeStyle = color("--plot-line");
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineTo(x(maxPower), chartBottom);
  ctx.lineTo(left, chartBottom);
  ctx.closePath();
  const area = ctx.createLinearGradient(0, top, 0, chartBottom);
  area.addColorStop(0, color("--plot-fill"));
  area.addColorStop(1, color("--plot-fade"));
  ctx.fillStyle = area;
  ctx.fill();

  const cursorX = x(power);
  const cursorY = y(boundAt(qubits, power));
  ctx.beginPath();
  ctx.moveTo(cursorX, top);
  ctx.lineTo(cursorX, chartBottom);
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = color("--plot-guide");
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(cursorX, cursorY, 4.5, 0, 2 * Math.PI);
  ctx.fillStyle = color("--panel");
  ctx.fill();
  ctx.strokeStyle = color("--plot-line");
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function SamplingPrecision() {
  const [qubits, setQubits] = useState(4);
  const [power, setPower] = useState(11);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sliderId = useId();
  const qubitsId = useId();
  const shots = (2 ** power).toLocaleString("en-US");
  const percent = (boundAt(qubits, power) * 100).toFixed(1);
  const progress = `${(power - minPower) / (maxPower - minPower) * 100}%`;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const draw = () => drawPrecision(canvas, qubits, power);
    const resize = new ResizeObserver(draw);
    const theme = new MutationObserver(draw);
    resize.observe(canvas);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    draw();
    return () => { resize.disconnect(); theme.disconnect(); };
  }, [power, qubits]);

  return <section className="panel precision-panel" aria-labelledby="precision-heading">
    <div className="panel-heading">
      <div><h2 id="precision-heading">Sampling precision</h2><p className="caption">Plan shots for a replication.</p></div>
      <div className="precision-qubits">
        <label htmlFor={qubitsId}>Qubits</label>
        <select id={qubitsId} value={qubits} onChange={(event) => setQubits(Number(event.target.value))}>
          {[2, 3, 4, 5, 6].map((count) => <option key={count} value={count}>{count}</option>)}
        </select>
      </div>
    </div>
    <div className="panel-body">
      <div className="chart-readout">
        <output className="chart-value" aria-label="99% sampling bound">{percent}<span>%</span></output>
        <div><strong>99% sampling bound</strong><p>Two runs with equal shot counts</p></div>
      </div>
      <figure className="precision-figure">
        <canvas ref={canvasRef} role="img" aria-label={`Modeled sampling bound falls as shots increase. With ${qubits} qubits and ${shots} shots per run, the bound is ${percent} percent.`}
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            const fraction = (event.clientX - rect.left - chartInset.left) / (rect.width - chartInset.left - chartInset.right);
            const point = Math.max(0, Math.min(1, fraction));
            setPower(Math.round(minPower + point * (maxPower - minPower)));
          }} />
        <figcaption className="axis-caption">Shots per run (log scale)</figcaption>
      </figure>
      <div className="shot-control">
        <label htmlFor={sliderId}>Shots per run</label>
        <input type="range" id={sliderId} min={minPower} max={maxPower} value={power} aria-valuetext={`${shots} shots`}
          style={{ "--shot-progress": progress } as CSSProperties}
          onChange={(event) => setPower(Number(event.target.value))} />
        <output htmlFor={sliderId}>{shots}</output>
      </div>
    </div>
  </section>;
}
