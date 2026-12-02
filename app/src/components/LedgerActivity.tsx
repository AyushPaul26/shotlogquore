import { activityWindows, type ActivityWindow, type LedgerActivity } from "../lib/chain";
import { outcomes } from "../lib/message";
import { Icon, IssueView, Link, short, type Resource } from "./Ui";

type BlockBucket = { start: bigint; end: bigint; counts: [number, number, number] };

function bucketRuns({ start, end, runs }: LedgerActivity): BlockBucket[] {
  const span = Number(end - start + 1n);
  const count = Math.min(24, span);
  const buckets = Array.from({ length: count }, (_, i): BlockBucket => ({
    start: start + BigInt(Math.ceil(i * span / count)),
    end: start + BigInt(Math.ceil((i + 1) * span / count) - 1),
    counts: [0, 0, 0],
  }));
  for (const { block, outcome } of runs) {
    if (outcome === 0 || outcome === 1 || outcome === 2) {
      buckets[Math.floor(Number(block - start) * count / span)].counts[outcome]++;
    }
  }
  return buckets;
}

function BlockChart({ data, message }: { data: LedgerActivity | null; message: string | null }) {
  const buckets = data ? bucketRuns(data) : [];
  const totals = buckets.map(({ counts }) => counts[0] + counts[1] + counts[2]);
  const step = Math.max(1, Math.ceil(Math.max(0, ...totals) / 4));
  const top = step * 4;
  const start = data?.start.toLocaleString("en-US") ?? "Earlier";
  const end = data?.end.toLocaleString("en-US") ?? "Head";

  return <figure className="block-chart">
    <div className="block-scale" aria-hidden="true">
      {data && [top, top - step, top - step * 2, step, 0].map((tick) => <span key={tick}>{tick}</span>)}
    </div>
    <div className="block-plot">
      {data && <div className="block-bars" role="img" aria-label={`${data.runs.length} submitted runs across blocks ${start} through ${end}`}
        style={{ gridTemplateColumns: `repeat(${buckets.length}, minmax(0, 1fr))` }}>
        {buckets.map(({ start, end, counts }, i) => <div className="block-column" key={start.toString()}
          title={`Blocks ${start}–${end}: ${counts[0]} completed, ${counts[1]} failed, ${counts[2]} aborted`}>
          <div className="block-bar" style={{ height: `${totals[i] / top * 100}%` }}>
            {counts.map((count, outcome) => count > 0 && <span key={outcome} className={`outcome-${outcome}`} style={{ flexGrow: count }} />)}
          </div>
        </div>)}
      </div>}
      {message && <div className="block-message"><Icon name="layers" /><p role="status">{message}</p></div>}
    </div>
    <figcaption className="block-axis"><span>{start}</span><span>Blocks</span><span>{end}</span></figcaption>
  </figure>;
}

export function ActivityPanel({ result, issue, blockWindow, onWindow, refresh }: {
  result: Resource<LedgerActivity>; issue: string | null; blockWindow: ActivityWindow;
  onWindow: (next: ActivityWindow) => void; refresh: () => void;
}) {
  const data = result.status === "ready" ? result.value : null;
  const message = result.status === "loading" ? "Reading blocks…" :
    result.status === "idle" ? issue :
      data?.runs.length === 0 ? "No runs in this block range." : null;

  return <section className="panel activity-panel" aria-labelledby="activity-heading">
    <div className="panel-heading">
      <div><h2 id="activity-heading">Run activity</h2><p className="caption">On-chain submissions</p></div>
      {result.status !== "idle" && <button type="button" className="button quiet refresh-activity" onClick={refresh} disabled={result.status === "loading"}>Refresh</button>}
    </div>
    <div className="panel-body">
      <div className="chart-readout activity-readout">
        <strong className="chart-value">{data ? data.runs.length.toLocaleString("en-US") : "—"}</strong>
        <span>Submitted runs</span>
      </div>
      {result.status === "error" ? <IssueView issue={result.issue} /> : <BlockChart data={data} message={message} />}
      <div className="activity-controls">
        <div className="activity-legend" aria-label="Run outcomes">
          {outcomes.map((name, i) => <span key={name}><i className={`outcome-${i}`} aria-hidden="true" />{name}</span>)}
        </div>
        {result.status !== "idle" && <div className="chart-ranges" role="group" aria-label="Block range">
          {activityWindows.map((value) => <button key={value} type="button" aria-pressed={blockWindow === value} onClick={() => onWindow(value)}>
            {value.toLocaleString("en-US")} blocks
          </button>)}
        </div>}
      </div>
    </div>
  </section>;
}

export function LatestRuns({ result }: { result: Resource<LedgerActivity> }) {
  const runs = result.status === "ready" ? result.value.runs.slice(0, 5) : [];
  return <section className="panel latest-panel" aria-labelledby="latest-heading">
    <div className="panel-heading"><h2 id="latest-heading">Recent runs</h2>
      <Link className="panel-link" href="/history">View history <Icon name="arrow" /></Link>
    </div>
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Recent runs table">
      <table>
        <thead><tr><th scope="col">Run</th><th scope="col">Outcome</th><th scope="col">Author</th><th scope="col">Block</th></tr></thead>
        <tbody>
          {runs.map(({ id, outcome, author, block }) => <tr key={id.toString()}>
            <th scope="row"><Link href={`/run/${id}`}>#{id.toString()}</Link></th>
            <td><span className={`run-outcome outcome-text-${outcome}`}>{outcomes[outcome]}</span></td>
            <td className="mono" title={author}>{short(author)}</td>
            <td className="mono">{block.toLocaleString("en-US")}</td>
          </tr>)}
          {runs.length === 0 && <tr><td className="empty-row" colSpan={4}>{result.status === "loading" ? "Reading recent runs…" :
            result.status === "error" ? "Recent runs are unavailable." :
              result.status === "idle" ? "Runs appear here after the ledger is configured." : "No runs in the selected block range."}</td></tr>}
        </tbody>
      </table>
    </div>
  </section>;
}
