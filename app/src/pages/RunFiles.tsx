import { useCallback, useState } from "react";
import { zeroHash, type Hex } from "viem";
import { FileInput, Fingerprint, Icon, IssueView, useResource, type Resource } from "../components/Ui";
import { readText, type ResultKind } from "../lib/canonical";
import { hashCircuit, hashResult } from "../lib/hash";
import { inspectManifest } from "../lib/manifest";

export function HashCheck({ label, digest, expected }: { label: string; digest: Resource<Hex>; expected: Hex | null }) {
  return <div className="file-check">
    <div className="file-check-title"><h3>{label}</h3>
      {digest.status === "ready" && <span className={`status-tag${expected && digest.value === expected ? " success-tag" : expected ? " mismatch-tag" : ""}`}>
        {expected ? digest.value === expected ? "Match" : "Mismatch" : "Reference needed"}
      </span>}
    </div>
    {digest.status === "idle" && <p className="caption">Waiting for a file.</p>}
    {digest.status === "loading" && <p className="caption" role="status">Computing fingerprint…</p>}
    {digest.status === "error" && <IssueView issue={digest.issue} />}
    {digest.status === "ready" && <dl className="record-fields compact">
      <div><dt>Selected file</dt><dd><Fingerprint value={digest.value} label={`selected ${label.toLowerCase()} hash`} /></dd></div>
      {expected && <div><dt>Expected</dt><dd><Fingerprint value={expected} label={`expected ${label.toLowerCase()} hash`} /></dd></div>}
    </dl>}
  </div>;
}

export function RunFiles({ manifestHash, resultHash, outcome, resultFile, setResultFile, setAuthenticatedKind }: {
  manifestHash: Hex; resultHash: Hex; outcome: number; resultFile: File | null;
  setResultFile: (file: File | null) => void; setAuthenticatedKind: (kind: ResultKind | null) => void;
}) {
  const [circuit, setCircuit] = useState<File | null>(null);
  const [manifest, setManifest] = useState<File | null>(null);
  const [pasted, setPasted] = useState("");
  const [manifestText, setManifestText] = useState("");
  const [selectedKind, setSelectedKind] = useState<ResultKind>("counts");
  const loadManifest = useCallback(async (signal: AbortSignal) => {
    const material = inspectManifest(manifest ? await readText(manifest) : manifestText);
    if (!signal.aborted) setAuthenticatedKind(material.hash === manifestHash && material.resultHash === resultHash ? material.kind : null);
    return material;
  }, [manifest, manifestText, manifestHash, resultHash, setAuthenticatedKind]);
  const manifestState = useResource(manifest || manifestText ? loadManifest : null);
  const material = manifestState.status === "ready" ? manifestState.value : null;
  const verified = material?.hash === manifestHash;
  const kind = verified ? material.kind : selectedKind;
  const loadCircuit = useCallback(() => hashCircuit(circuit!), [circuit]);
  const loadResult = useCallback(async () => hashResult(await readText(resultFile!), kind), [resultFile, kind]);
  const circuitDigest = useResource(circuit ? loadCircuit : null);
  const resultDigest = useResource(resultFile && resultHash !== zeroHash ? loadResult : null);
  const manifestDigest: Resource<Hex> = manifestState.status === "ready"
    ? { status: "ready", value: manifestState.value.hash } : manifestState;

  return <section className="panel" aria-labelledby="file-check-heading">
    <div className="panel-heading">
      <div className="panel-title"><span className="icon-tile"><Icon name="lock" /></span><h2 id="file-check-heading">Verify files</h2></div>
      <span className="caption">Local file check</span>
    </div>
    <div className="panel-body form-stack">
      <div>
        <FileInput label="Manifest file" hint="The version 1 JSON shared by the author" file={manifest} onChange={(file) => {
          setAuthenticatedKind(null); setManifest(file); setManifestText("");
        }} />
        <details className="form-details"><summary>Paste manifest JSON</summary>
          <label className="field"><span>Manifest JSON</span><textarea className="mono" rows={4} value={pasted} onChange={(event) => setPasted(event.target.value)} /></label>
          <button className="button secondary" type="button" disabled={!pasted.trim()} onClick={() => {
            setAuthenticatedKind(null); setManifest(null); setManifestText(pasted.trim());
          }}>Check pasted manifest</button>
        </details>
        <HashCheck label="Manifest" digest={manifestDigest} expected={manifestHash} />
        {verified && material.resultHash !== resultHash && <p className="notice error" role="alert">The signed manifest refers to a different result fingerprint.</p>}
        {verified && <details className="form-details"><summary>Verified manifest fields</summary><pre>{material.json}</pre></details>}
      </div>
      <div>
        <FileInput label="Circuit file" hint="UTF-8 circuit text" file={circuit} onChange={setCircuit} />
        <HashCheck label="Circuit" digest={circuitDigest} expected={verified ? material.circuitHash : null} />
        {!verified && <p className="caption">Check the shared manifest to obtain the committed circuit fingerprint.</p>}
      </div>
      {resultHash === zeroHash ? <p className="notice">This run has no result fingerprint.</p> : <div>
        {!verified && <label className="field"><span>Result format</span><select value={selectedKind} onChange={(event) => setSelectedKind(event.target.value as ResultKind)}>
          <option value="counts">Measured counts</option><option value="probabilities">Probabilities</option>
          {outcome !== 0 && <option value="error-log">Error log</option>}
        </select></label>}
        <FileInput label="Original result file" hint={kind === "error-log" ? "UTF-8 log text" : kind === "counts" ? "JSON bitstrings and counts" : "JSON bitstrings and decimal strings"}
          file={resultFile} onChange={setResultFile} />
        <HashCheck label="Result" digest={resultDigest} expected={resultHash} />
      </div>}
    </div>
  </section>;
}
