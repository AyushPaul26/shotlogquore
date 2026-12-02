import {
  createPublicClient, encodeAbiParameters, getAbiItem, http, keccak256, maxUint256, parseAbi, parseEventLogs,
  zeroHash, type Address, type Hex,
} from "viem";
import { diana, isHash, type Deployment } from "./config";
import type { Action } from "./message";
import { shotLogAbi } from "./shotlogAbi";

export const client = createPublicClient({ chain: diana, transport: http(undefined, { timeout: 8500, retryCount: 1 }) });
export const VERIFY = "0x0000000000000000000000000000000000000a01";
const KEY_STATUS = "0x0000000000000000000000000000000000000a02";
export const pqcAbi = parseAbi([
  "function pqcKeyStatus(address account) view returns (bool registered, uint8 algorithmId, bytes pubkey, bool possessionProven)",
  "function pqcVerify(bytes pubkey, bytes signature, bytes message) view returns (bool)",
]);

const submitted = getAbiItem({ abi: shotLogAbi, name: "RunSubmitted" });
const attested = getAbiItem({ abi: shotLogAbi, name: "Attested" });
const planned = getAbiItem({ abi: shotLogAbi, name: "PlanCommitted" });
// UNVERIFIED against the public RPC range limit. Keep each log request bounded.
const LOG_SPAN = 4000n;
const PAGE_SIZE = 15;

export function contract(deployment: Deployment) {
  return { address: deployment.address, abi: shotLogAbi } as const;
}

export async function keyStatus(account: Address, blockNumber?: bigint) {
  const [registered, algorithm, pubkey, proven] = await client.readContract({
    address: KEY_STATUS, abi: pqcAbi, functionName: "pqcKeyStatus", args: [account], blockNumber,
  });
  return { registered, algorithm, pubkey, proven };
}

export function readRun(deployment: Deployment, id: bigint, blockNumber?: bigint) {
  return client.readContract({ ...contract(deployment), functionName: "getRun", args: [id], blockNumber });
}

export function readPlan(deployment: Deployment, hash: Hex) {
  return client.readContract({ ...contract(deployment), functionName: "plans", args: [hash] });
}

export function hasAttested(deployment: Deployment, id: bigint, account: Address) {
  return client.readContract({ ...contract(deployment), functionName: "attested", args: [id, account] });
}

export function validRunLocator(input: string) {
  return isHash(input) || (/^[1-9]\d{0,77}$/.test(input) && BigInt(input) <= maxUint256);
}

export function submittedId(deployment: Deployment, logs: Awaited<ReturnType<typeof client.getTransactionReceipt>>["logs"]) {
  return parseEventLogs({ abi: shotLogAbi, eventName: "RunSubmitted", logs, strict: true })
    .find((log) => log.address.toLowerCase() === deployment.address.toLowerCase())?.args.runId;
}

export function confirmAction(deployment: Deployment, action: Action, account: Address, logs: Awaited<ReturnType<typeof client.getTransactionReceipt>>["logs"]) {
  const fromContract = logs.filter(({ address }) => address.toLowerCase() === deployment.address.toLowerCase());
  const same = (left: Hex, right: Hex) => left.toLowerCase() === right.toLowerCase();
  switch (action.kind) {
    case "plan": {
      const event = parseEventLogs({ abi: shotLogAbi, eventName: "PlanCommitted", logs: fromContract, strict: true })
        .find(({ args }) => same(args.author, account) && same(args.planHash, action.planHash));
      return { confirmed: !!event };
    }
    case "submit": {
      const event = parseEventLogs({ abi: shotLogAbi, eventName: "RunSubmitted", logs: fromContract, strict: true })
        .find(({ args }) => same(args.author, account) && same(args.manifestHash, action.manifestHash) &&
          same(args.resultHash, action.resultHash) && args.outcome === action.outcome && same(args.planHash, action.planHash));
      return { confirmed: !!event, runId: event?.args.runId };
    }
    case "attest": {
      const event = parseEventLogs({ abi: shotLogAbi, eventName: "Attested", logs: fromContract, strict: true })
        .find(({ args }) => same(args.attester, account) && args.runId === action.runId && args.agrees === action.agrees &&
          same(args.replicaResultHash, action.replicaResultHash));
      return { confirmed: !!event };
    }
  }
}

export async function resolveRun(deployment: Deployment, locator: string) {
  if (!validRunLocator(locator)) throw new Error("Enter a positive run ID or a 32-byte EVM transaction hash.");
  if (isHash(locator)) {
    const receipt = await client.getTransactionReceipt({ hash: locator });
    const id = receipt.status === "success" ? submittedId(deployment, receipt.logs) : undefined;
    if (id === undefined) throw new Error("This transaction does not contain a run from the configured ShotLog deployment.");
    return { id, run: await readRun(deployment, id), transactionHash: locator };
  }

  const id = BigInt(locator);
  const run = await readRun(deployment, id);
  const [event] = await client.getLogs({
    address: deployment.address, event: submitted, args: { runId: id },
    fromBlock: run.blockNumber, toBlock: run.blockNumber, strict: true,
  }).catch(() => []);
  return { id, run, transactionHash: event?.transactionHash ?? null };
}

export type HistoryCursor = { end: bigint; before?: bigint; snapshot: bigint };
type RunSummary = { id: bigint; author: Address; outcome: number; block: bigint };
export type HistoryRow = RunSummary & { agrees: number; disagrees: number };
export const activityWindows = [500, 2_000, 4_000] as const;
export type ActivityWindow = (typeof activityWindows)[number];
export type LedgerActivity = { start: bigint; end: bigint; runs: RunSummary[] };

function chunkStart(end: bigint, floor: bigint, span = LOG_SPAN) {
  const start = end - span + 1n;
  return start > floor ? start : floor;
}

export async function readLedgerActivity(deployment: Deployment, blockWindow: ActivityWindow, signal: AbortSignal): Promise<LedgerActivity> {
  // Bypass viem's block-number cache so an explicit refresh sees the current head.
  const end = await client.getBlockNumber({ cacheTime: 0 });
  if (end < deployment.block) throw new Error("The testnet has not reached the configured deployment block.");
  const start = chunkStart(end, deployment.block, BigInt(blockWindow));
  signal.throwIfAborted();
  const events = await client.getLogs({ address: deployment.address, event: submitted, fromBlock: start, toBlock: end, strict: true });
  const runs = events.map(({ args, blockNumber }) => ({ id: args.runId, author: args.author, outcome: args.outcome, block: blockNumber }))
    .sort((a, b) => a.id === b.id ? 0 : a.id > b.id ? -1 : 1);
  return { start, end, runs };
}

export async function historyPage(deployment: Deployment, cursor?: HistoryCursor, author?: Address, signal?: AbortSignal) {
  const snapshot = cursor?.snapshot ?? await client.getBlockNumber();
  const end = cursor?.end ?? snapshot;
  const start = chunkStart(end, deployment.block);
  if (end < start) return { rows: [] as HistoryRow[], next: null, start };

  const events = await client.getLogs({
    address: deployment.address, event: submitted, args: author ? { author } : undefined,
    fromBlock: start, toBlock: end, strict: true,
  });
  const ordered = events.filter(({ args }) => cursor?.before === undefined || args.runId < cursor.before)
    .sort((a, b) => a.args.runId > b.args.runId ? -1 : 1);
  const page = ordered.slice(0, PAGE_SIZE);
  const rows: HistoryRow[] = page.map(({ args, blockNumber }) => ({
    id: args.runId, author: args.author, outcome: args.outcome, block: blockNumber, agrees: 0, disagrees: 0,
  }));

  if (rows.length) {
    const byId = new Map(rows.map((row) => [row.id, row]));
    for (let from = rows[rows.length - 1].block; from <= snapshot; from += LOG_SPAN) {
      signal?.throwIfAborted();
      const to = from + LOG_SPAN - 1n;
      const attestations = await client.getLogs({
        address: deployment.address, event: attested, args: { runId: rows.map(({ id }) => id) },
        fromBlock: from, toBlock: to < snapshot ? to : snapshot, strict: true,
      });
      for (const { args } of attestations) {
        const row = byId.get(args.runId);
        if (row && args.agrees) row.agrees++;
        else if (row) row.disagrees++;
      }
    }
  }

  const last = rows[rows.length - 1];
  const next: HistoryCursor | null = ordered.length > PAGE_SIZE && last
    ? { end: last.block, before: last.id, snapshot }
    : start > deployment.block ? { end: start - 1n, snapshot } : null;
  return { rows, next, start };
}

export async function authorLink(deployment: Deployment, id: bigint, author: Address, signal: AbortSignal) {
  const snapshot = await client.getBlockNumber();
  let head: Hex = zeroHash;
  let previous: bigint | null = null;
  let link: bigint | null = null;
  let found = false;
  let matches = true;
  for (let from = deployment.block; from <= snapshot; from += LOG_SPAN) {
    signal.throwIfAborted();
    const to = from + LOG_SPAN - 1n;
    const events = await client.getLogs({
      address: deployment.address, event: submitted, args: { author }, fromBlock: from,
      toBlock: to < snapshot ? to : snapshot, strict: true,
    });
    for (const { args } of events.sort((a, b) => a.args.runId < b.args.runId ? -1 : 1)) {
      const computed = keccak256(encodeAbiParameters(
        [{ type: "uint256" }, { type: "bytes32" }, { type: "bytes32" }, { type: "uint8" }, { type: "bytes32" }],
        [args.runId, args.manifestHash, args.resultHash, args.outcome, args.prevHead],
      ));
      if (args.prevHead !== head || args.newHead !== computed) matches = false;
      if (args.runId === id) { link = previous; found = true; }
      previous = args.runId;
      head = computed;
    }
  }
  const actual = await client.readContract({ ...contract(deployment), functionName: "headOf", args: [author], blockNumber: snapshot });
  return { previous: link, verified: found && matches && head === actual };
}

export async function recentPlans(deployment: Deployment, author: Address, signal: AbortSignal) {
  const head = await client.getBlockNumber();
  const hashes: Hex[] = [];
  const recentFloor = head - 3n * LOG_SPAN;
  const floor = recentFloor > deployment.block ? recentFloor : deployment.block;
  for (let end = head - 1n; end >= floor && hashes.length < 8;) {
    signal.throwIfAborted();
    const start = chunkStart(end, floor);
    const events = await client.getLogs({
      address: deployment.address, event: planned, args: { author }, fromBlock: start, toBlock: end, strict: true,
    });
    hashes.push(...events.reverse().map(({ args }) => args.planHash));
    end = start - 1n;
  }
  return hashes.slice(0, 8);
}
