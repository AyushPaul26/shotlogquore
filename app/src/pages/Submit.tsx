import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { zeroAddress, zeroHash, type Hex } from "viem";
import { Transaction } from "../components/Transaction";
import { FileInput, Fingerprint, Icon, IssueView, Link, saveJson, useResource } from "../components/Ui";
import type { ResultKind } from "../lib/canonical";
import { client, readPlan, recentPlans } from "../lib/chain";
import { isHash, type Deployment } from "../lib/config";
import { explain, type Issue } from "../lib/errors";
import { associations, emptyMetadata, FieldError, preparePlan, prepareRun, type Metadata } from "../lib/manifest";
import { outcomes, type Action, type Outcome } from "../lib/message";
import type { Wallet } from "../lib/qorex";

type Props = { deployment: Deployment | null; wallet: Wallet | null; connect: () => void; plan?: boolean };
type Review = {
  action: Action; circuitHash: Hex; json: string; manifestHash?: Hex; resultHash?: Hex; planHash: Hex;
};

const outcomeHelp = ["Anchor the circuit, run settings, and result file.",
  "Record a failed attempt. You may attach an error log or partial result.",
  "Record a stopped attempt. The result file is optional."];

const associationLabels: Record<(typeof associations)[number], string> = {
  provider_linked: "Provider linked", configuration_linked: "Configuration linked", timestamp_matched: "Timestamp matched",
  nearest_available: "Nearest available", current_at_retrieval: "Current at retrieval", unavailable: "Unavailable",
};

function MetadataFields({ meta, change, errorField, plan }: {
  meta: Metadata; change: (field: keyof Metadata, value: string) => void; errorField: string; plan: boolean;
}) {
  function field(name: keyof Metadata, label: string, inputMode?: "numeric") {
    return <label className="field" htmlFor={name}><span>{label}</span><input id={name} value={meta[name]} inputMode={inputMode}
      aria-invalid={errorField === name || undefined} onChange={(event) => change(name, event.target.value)} /></label>;
  }
  return <>
    <div className="fields">
      {field("provider", "Provider")}
      {field("backend", "Backend name")}
      <label className="field"><span>Backend type</span><select id="backendKind" value={meta.backendKind}
        aria-invalid={errorField === "backendKind" || undefined} onChange={(event) => change("backendKind", event.target.value)}>
        <option value="">Choose a backend type</option><option value="hardware">Hardware</option><option value="simulator">Simulator</option>
      </select></label>
      {field("shots", "Shots", "numeric")}
      {field("sdk", "SDK or software")}
      {field("sdkVersion", "Software version")}
    </div>
    <details className="form-details" open={errorField && !["circuit", "result", "planHash", "provider", "backend", "backendKind", "shots", "sdk", "sdkVersion"].includes(errorField) ? true : undefined}>
      <summary>Additional metadata</summary>
      <div className="fields">
        {field("pythonVersion", "Python version")}
        {field("lockfileHash", "Lockfile fingerprint")}
        {field("optimizationLevel", "Optimization level", "numeric")}
        {field("layout", "Layout")}
        {field("routing", "Routing")}
        {!plan && <>
          {field("seed", "Simulator seed", "numeric")}
          {field("jobId", "Job ID")}
          {field("startedAt", "Start time (ISO 8601)")}
          {field("finishedAt", "Finish time (ISO 8601)")}
          {field("calibrationReference", "Calibration reference")}
          <label className="field"><span>Calibration association</span><select value={meta.association} onChange={(event) => change("association", event.target.value)}>
            {associations.map((association) => <option key={association} value={association}>{associationLabels[association]}</option>)}
          </select></label>
          {field("observedAt", "Calibration observation time (ISO 8601)")}
        </>}
      </div>
    </details>
  </>;
}

export function Submit({ deployment, wallet, connect, plan = false }: Props) {
  const [meta, setMeta] = useState(emptyMetadata);
  const [circuit, setCircuit] = useState<File | null>(null);
  const [result, setResult] = useState<File | null>(null);
  const [kind, setKind] = useState<ResultKind>("counts");
  const [outcome, setOutcome] = useState<Outcome>(0);
  const [planHash, setPlanHash] = useState("");
  const [notes, setNotes] = useState("");
  const [review, setReview] = useState<Review | null>(null);
  const [errorField, setErrorField] = useState("");
  const [issue, setIssue] = useState<Issue | null>(null);
  const [building, setBuilding] = useState(false);
  const [transactionBusy, setTransactionBusy] = useState(false);
  const reviewHeading = useRef<HTMLHeadingElement>(null);

  const loadPlans = useCallback((signal: AbortSignal) => deployment && wallet
    ? recentPlans(deployment, wallet.address, signal) : Promise.resolve([]), [deployment, wallet]);
  const recent = useResource(!plan && deployment && wallet ? loadPlans : null);
  useEffect(() => { if (review) reviewHeading.current?.focus(); }, [review]);

  function change(field: keyof Metadata, value: string) {
    setMeta((previous) => ({ ...previous, [field]: value }));
  }

  async function preview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (building) return;
    setIssue(null);
    setErrorField("");
    setBuilding(true);
    try {
      if (plan) {
        const draft = await preparePlan(meta, circuit);
        setReview({ ...draft, action: { kind: "plan", planHash: draft.planHash } });
        return;
      }
      const draft = await prepareRun(meta, circuit, result, kind, outcome);
      const attachedPlan = planHash.trim().toLowerCase() || zeroHash;
      if (!isHash(attachedPlan)) throw new FieldError("planHash", "Enter a 32-byte plan fingerprint.");
      if (deployment && attachedPlan !== zeroHash) {
        const [[author, block], latest] = await Promise.all([readPlan(deployment, attachedPlan), client.getBlockNumber()]);
        if (author === zeroAddress) throw new FieldError("planHash", "No committed plan has that fingerprint.");
        if (wallet && author !== wallet.address) throw new FieldError("planHash", "This plan belongs to a different account.");
        if (block >= latest) throw new FieldError("planHash", "Wait for the next block before attaching this plan.");
      }
      setReview({ ...draft, action: { kind: "submit", manifestHash: draft.manifestHash, resultHash: draft.resultHash, outcome, planHash: attachedPlan } });
    } catch (error) {
      if (error instanceof FieldError) setErrorField(error.field);
      setIssue(explain(error));
    } finally { setBuilding(false); }
  }

  return <main id="main-content" tabIndex={-1} className="page">
    <div className="page-heading">
      <Link href="/" className="back-link">← Overview</Link>
      <h1>{plan ? "Commit a plan" : "Record a run"}</h1>
      <p>{plan ? "Timestamp your circuit and planned settings before running the experiment." : "Fingerprint your experiment files and sign a record for the diana ledger."}</p>
      <nav className="form-modes" aria-label="Record type">
        <Link href="/submit" aria-current={!plan ? "page" : undefined}>Experiment run</Link>
        <Link href="/plan" aria-current={plan ? "page" : undefined}>Plan commitment</Link>
      </nav>
    </div>
    <div className="flow-layout">
      {review ? <section className="panel" aria-labelledby="review-title">
        <div className="panel-heading"><h2 id="review-title" ref={reviewHeading} tabIndex={-1}>{plan ? "Review plan" : "Review run"}</h2>
          <button type="button" className="text-button" onClick={() => setReview(null)} disabled={transactionBusy}>Edit details</button></div>
        <div className="panel-body">
          <dl className="record-fields">
            <div><dt>Circuit fingerprint</dt><dd><Fingerprint value={review.circuitHash} label="circuit fingerprint" /></dd></div>
            {review.action.kind === "plan" && <div><dt>Plan fingerprint</dt><dd><Fingerprint value={review.planHash} label="plan fingerprint" /></dd></div>}
            {review.action.kind === "submit" && <>
              <div><dt>Outcome</dt><dd>{outcomes[review.action.outcome]}</dd></div>
              <div><dt>Result fingerprint</dt><dd>{review.resultHash === zeroHash ? "No result attached" : <Fingerprint value={review.action.resultHash} label="result fingerprint" />}</dd></div>
              <div><dt>Manifest fingerprint</dt><dd><Fingerprint value={review.action.manifestHash} label="manifest fingerprint" /></dd></div>
              {review.action.planHash !== zeroHash && <div><dt>Attached plan</dt><dd><Fingerprint value={review.action.planHash} label="attached plan fingerprint" /></dd></div>}
            </>}
          </dl>
          {review.action.kind === "submit" && review.action.planHash !== zeroHash && review.action.planHash !== review.planHash &&
            <p className="notice">The attached plan fingerprint differs from the current settings. Review both files before signing.</p>}
          <details className="form-details"><summary>Canonical {plan ? "plan" : "manifest"} JSON</summary><pre>{review.json}</pre></details>
          <button type="button" className="button secondary" onClick={() => saveJson(plan ? "shotlog-plan.json" : "shotlog-manifest.json", review.json)}>
            Download {plan ? "plan" : "manifest"}
          </button>
          <Transaction action={review.action} deployment={deployment} wallet={wallet} connect={connect} onBusyChange={setTransactionBusy} />
        </div>
      </section> : <form className="form-stack" noValidate onSubmit={(event) => void preview(event)}>
        <section className="panel" aria-labelledby="files-heading">
          <div className="panel-heading">
            <div className="panel-title"><span className="icon-tile"><Icon name="file" /></span><h2 id="files-heading">{plan ? "Circuit" : "Experiment files"}</h2></div>
            <span className="caption">Processed locally</span>
          </div>
          <fieldset className="panel-body" disabled={building}>
            {!plan && <div className="fields">
              <label className="field"><span>Run outcome</span><select value={outcome} onChange={(event) => {
                const next = Number(event.target.value) as Outcome;
                setOutcome(next);
                if (next === 0 && kind === "error-log") setKind("counts");
              }}>{outcomes.map((value, index) => <option key={value} value={index}>{value}</option>)}</select></label>
              <label className="field"><span>Result format</span><select value={kind} onChange={(event) => setKind(event.target.value as ResultKind)}>
                <option value="counts">Measured counts</option><option value="probabilities">Probabilities</option>
                {outcome !== 0 && <option value="error-log">Error log</option>}
              </select></label>
            </div>}
            {!plan && <p className="caption">{outcomeHelp[outcome]}</p>}
            <div className="file-stack">
              <FileInput id="circuit" label="Circuit file" hint="UTF-8 text under 1 MB" file={circuit} onChange={setCircuit} disabled={building} />
              {!plan && <FileInput id="result" label={kind === "error-log" ? "Error log" : kind === "counts" ? "Counts file" : "Probabilities file"}
                hint={kind === "error-log" ? "UTF-8 log text" : kind === "counts" ? "JSON bitstrings and whole-number counts" : "JSON bitstrings and decimal strings"}
                file={result} onChange={setResult} disabled={building} />}
            </div>
          </fieldset>
        </section>
        <section className="panel" aria-labelledby="settings-heading">
          <div className="panel-heading"><h2 id="settings-heading">Experiment settings</h2></div>
          <fieldset className="panel-body" disabled={building}><MetadataFields meta={meta} change={change} errorField={errorField} plan={plan} /></fieldset>
        </section>
        {!plan && <section className="panel" aria-labelledby="plan-heading">
          <div className="panel-heading"><h2 id="plan-heading">Plan and notes</h2><span className="caption">Optional</span></div>
          <fieldset className="panel-body" disabled={building}>
            <label className="field"><span>Committed plan fingerprint</span><input id="planHash" className="mono" value={planHash}
              aria-invalid={errorField === "planHash" || undefined} onChange={(event) => setPlanHash(event.target.value)} spellCheck={false} /></label>
            {recent.status === "loading" && <p className="caption" role="status">Looking for recent plans…</p>}
            {recent.status === "ready" && recent.value.length > 0 && <label className="field"><span>Recent plans from this account</span>
              <select value={recent.value.find((value) => value === planHash) ?? ""} onChange={(event) => setPlanHash(event.target.value)}>
                <option value="">Choose a plan</option>{recent.value.map((hash) => <option key={hash} value={hash}>{hash}</option>)}
              </select></label>}
            {recent.status === "error" && <p className="caption">Recent plans are unavailable. You can enter a fingerprint directly.</p>}
            <p className="caption">Plans must be committed in an earlier block by the same account. <Link href="/plan">Commit a plan</Link>.</p>
            <label className="field"><span>Private notes</span><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} />
              <small>Kept in this form until you leave the page.</small></label>
          </fieldset>
        </section>}
        {issue && <IssueView issue={issue} />}
        <div className="actions form-actions"><button type="submit" className="button primary" disabled={building}>{building ? "Preparing…" : plan ? "Review plan" : "Review fingerprints"}<Icon name="arrow" /></button></div>
      </form>}
      <aside className="flow-guide panel" aria-labelledby="workflow-heading">
        <div className="panel-heading"><h2 id="workflow-heading">{plan ? "Plan workflow" : "Record workflow"}</h2></div>
        <div className="panel-body">
          <ol className="flow-steps">
            <li aria-current={!review ? "step" : undefined}><strong>Prepare</strong><p>{plan ? "Add your circuit and planned settings." : "Add files and experiment settings."}</p></li>
            <li aria-current={review ? "step" : undefined}><strong>Review</strong><p>Inspect fingerprints and download the {plan ? "plan" : "manifest"}.</p></li>
            <li><strong>Sign and submit</strong><p>Approve the signature and transaction in QoreX.</p></li>
          </ol>
          {!deployment && <div className="flow-note"><span className="status-dot" aria-hidden="true" /><p>You can prepare and download records before a Diana deployment is configured.</p></div>}
        </div>
      </aside>
    </div>
  </main>;
}
