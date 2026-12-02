import { useCallback, useState } from "react";
import { toQorAddress } from "@qorechain/evm/window";
import { zeroAddress, zeroHash } from "viem";
import { ExplorerLink, Fingerprint, Icon, IssueView, Link, useResource } from "../components/Ui";
import type { ResultKind } from "../lib/canonical";
import { authorLink, readPlan, readRun, resolveRun, validRunLocator } from "../lib/chain";
import type { Deployment } from "../lib/config";
import { outcomes } from "../lib/message";
import type { Wallet } from "../lib/qorex";
import { Attestation } from "./Attestation";
import { RunFiles } from "./RunFiles";

export function Run({ deployment, locator, wallet, connect }: {
  deployment: Deployment | null; locator: string; wallet: Wallet | null; connect: () => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const valid = validRunLocator(locator);
  const load = useCallback(() => resolveRun(deployment!, locator), [deployment, locator, attempt]);
  const data = useResource(deployment && valid ? load : null);

  return <main id="main-content" tabIndex={-1} className="page page-wide">
    <div className="page-heading">
      <Link className="back-link" href="/history">← Run history</Link>
      <h1>{data.status === "ready" ? `Run ${data.value.id}` : "Run record"}</h1>
      {data.status === "ready" && <p>Inspect the ledger entry, verify the shared files, or attest to a rerun.</p>}
    </div>
    {!valid && <IssueView issue={{ message: "Use a positive run ID or a full EVM transaction hash." }} />}
    {valid && !deployment && <section className="panel"><div className="panel-body empty-state">
      <span className="icon-tile"><Icon name="layers" /></span><h2>Run lookup is unavailable</h2>
      <p role="status">Deployment on QoreChain diana is pending.</p>
      <Link className="button secondary" href="/history">Return to history</Link>
    </div></section>}
    {data.status === "loading" && <p className="notice" role="status">Looking up the run on diana…</p>}
    {data.status === "error" && <><IssueView issue={data.issue} /><button type="button" className="button secondary" onClick={() => setAttempt(attempt + 1)}>Try again</button></>}
    {data.status === "ready" && deployment && <RunRecord key={data.value.id.toString()} data={data.value} deployment={deployment} wallet={wallet} connect={connect} />}
  </main>;
}

function RunRecord({ data, deployment, wallet, connect }: {
  data: Awaited<ReturnType<typeof resolveRun>>; deployment: Deployment; wallet: Wallet | null; connect: () => void;
}) {
  const [resultFile, setResultFile] = useState<File | null>(null);
  const [authenticatedKind, setAuthenticatedKind] = useState<ResultKind | null>(null);
  const [refresh, setRefresh] = useState(0);
  const { id, transactionHash } = data;
  const loadFresh = useCallback(() => readRun(deployment, id), [deployment, id, refresh]);
  const fresh = useResource(refresh > 0 ? loadFresh : null);
  const run = fresh.status === "ready" ? fresh.value : data.run;
  const loadPlan = useCallback(() => readPlan(deployment, run.planHash), [deployment, run.planHash]);
  const plan = useResource(run.planHash !== zeroHash ? loadPlan : null);
  const loadLink = useCallback((signal: AbortSignal) => authorLink(deployment, id, run.author, signal), [deployment, id, run.author]);
  const authorHistory = useResource(loadLink);
  const date = new Date(Number(run.timestamp) * 1000);
  const timestamp = Number.isNaN(date.valueOf()) ? run.timestamp.toString() : date.toISOString().replace("T", " ").replace(".000Z", " UTC");
  const planBlock = plan.status === "ready" && plan.value[0] !== zeroAddress ? plan.value[1] : null;

  return <div className="form-stack">
    <section className="panel" aria-labelledby="record-heading">
      <div className="panel-heading"><div className="panel-title"><span className="icon-tile"><Icon name="layers" /></span><h2 id="record-heading">Ledger record</h2></div>
        <span className={`status-tag${run.outcome === 0 ? " success-tag" : ""}`}>{outcomes[run.outcome]}</span></div>
      <div className="panel-body">
        <dl className="metrics summary-metrics">
          <div><dt>Block</dt><dd>{run.blockNumber.toString()}</dd></div>
          <div><dt>Agree</dt><dd>{run.agrees}</dd></div>
          <div><dt>Disagree</dt><dd>{run.disagrees}</dd></div>
        </dl>
        {fresh.status === "loading" && <p className="caption" role="status">Refreshing attestation counts…</p>}
        {fresh.status === "error" && <div><IssueView issue={fresh.issue} /><button type="button" className="text-button" onClick={() => setRefresh(refresh + 1)}>Refresh counts</button></div>}
        <dl className="record-fields">
          <div><dt>Author</dt><dd><Fingerprint value={run.author} label="EVM author address" /><Fingerprint value={toQorAddress(run.author)} label="qor author address" /></dd></div>
          <div><dt>Recorded at</dt><dd>{timestamp}</dd></div>
          <div><dt>Manifest fingerprint</dt><dd><Fingerprint value={run.manifestHash} label="manifest fingerprint" /></dd></div>
          <div><dt>Result fingerprint</dt><dd>{run.resultHash === zeroHash ? "No result attached" : <Fingerprint value={run.resultHash} label="result fingerprint" />}</dd></div>
          <div><dt>Signing key fingerprint</dt><dd><Fingerprint value={run.keyHash} label="key fingerprint" /></dd></div>
          <div><dt>Plan commitment</dt><dd>
            {run.planHash === zeroHash ? "None" : <>
              <Fingerprint value={run.planHash} label="committed plan" />
              {plan.status === "loading" && <span role="status">Looking up the plan…</span>}
              {plan.status === "error" && <span>Plan lookup is unavailable.</span>}
              {planBlock !== null && <span>Planned {(run.blockNumber - planBlock).toString()} blocks before the run.</span>}
            </>}
          </dd></div>
          <div><dt>Transaction</dt><dd>{transactionHash ? <><Fingerprint value={transactionHash} label="run transaction hash" /><ExplorerLink hash={transactionHash} /></> : "The event hash is unavailable."}</dd></div>
        </dl>
      </div>
    </section>
    <section className="panel" aria-labelledby="chain-heading">
      <div className="panel-heading"><h2 id="chain-heading">Author history</h2></div>
      <div className="panel-body">
        {run.prevHead !== zeroHash && <p className="caption">Previous head <Fingerprint value={run.prevHead} label="previous author head" /></p>}
        {authorHistory.status === "loading" && <p role="status">Checking the author’s submitted runs…</p>}
        {authorHistory.status === "error" && <IssueView issue={authorHistory.issue} />}
        {authorHistory.status === "ready" && <>
          {authorHistory.value.verified ? <p className="notice success">Submitted history matches the on-chain author head.</p> :
            <p className="notice error" role="alert">The retrieved history does not verify against the on-chain author head.</p>}
          {authorHistory.value.previous !== null ? <Link href={`/run/${authorHistory.value.previous}`}>Previous submitted run</Link> :
            authorHistory.value.verified && <p>This is the author’s first submitted run.</p>}
        </>}
        <p className="caption">Runs never submitted leave no trace.</p>
      </div>
    </section>
    <RunFiles manifestHash={run.manifestHash} resultHash={run.resultHash} outcome={run.outcome}
      resultFile={resultFile} setResultFile={setResultFile} setAuthenticatedKind={setAuthenticatedKind} />
    <Attestation deployment={deployment} id={id} author={run.author} outcome={run.outcome} resultHash={run.resultHash}
      wallet={wallet} connect={connect} onConfirmed={() => setRefresh((value) => value + 1)}
      original={resultFile} setOriginal={setResultFile} authenticatedKind={authenticatedKind} />
  </div>;
}
