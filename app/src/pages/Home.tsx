import { useCallback, useState } from "react";
import { ActivityPanel, LatestRuns } from "../components/LedgerActivity";
import { Readiness } from "../components/Readiness";
import { RunLookup } from "../components/RunLookup";
import { SamplingPrecision } from "../components/SamplingPrecision";
import { Fingerprint, Icon, Link, useResource } from "../components/Ui";
import { readLedgerActivity, type ActivityWindow } from "../lib/chain";
import { EVM_CHAIN_ID } from "../lib/config";
import { deployment, deploymentError } from "../lib/deployment";
import type { Wallet } from "../lib/qorex";

function LedgerCoins() {
  return <span className="ledger-coins" aria-hidden="true">
    <span className="coin coin-back"><span className="coin-face"><Icon name="layers" /></span></span>
    <span className="coin coin-roll"><span className="coin-face"><Icon name="layers" /></span><span className="coin-face coin-reverse"><Icon name="layers" /></span></span>
  </span>;
}

export function Home({ wallet, connect, connecting }: { wallet: Wallet | null; connect: () => void; connecting: boolean }) {
  const [blockWindow, setBlockWindow] = useState<ActivityWindow>(2_000);
  const [refresh, setRefresh] = useState(0);
  const load = useCallback((signal: AbortSignal) => readLedgerActivity(deployment!, blockWindow, signal), [blockWindow, refresh]);
  const activity = useResource(deployment ? load : null);

  return <main id="main-content" tabIndex={-1} className="page home-page">
    <header className="terminal-heading">
      <div><h1>Ledger overview</h1><p>Record quantum runs and review independent replications.</p></div>
      <div className="actions">
        <Link className="button secondary" href="/plan">Commit a plan</Link>
        <Link className="button primary" href="/submit"><Icon name="plus" />Record a run</Link>
      </div>
    </header>

    <dl className="terminal-strip" aria-label="Network and signing">
      <div><dt>Network</dt><dd>QoreChain Diana</dd></div>
      <div><dt>EVM chain</dt><dd className="mono">{EVM_CHAIN_ID}</dd></div>
      <div><dt>Ledger contract</dt><dd>{deployment ?
        <Fingerprint value={deployment.address} label="contract address" /> :
        <span className="contract-status"><i aria-hidden="true" />Awaiting configuration</span>}</dd></div>
      <div className="signing-spec"><dt>Signing standard</dt><dd className="mono">ML-DSA-87</dd><LedgerCoins /></div>
    </dl>

    <div className="terminal-grid">
      <SamplingPrecision />
      <ActivityPanel result={activity} issue={deploymentError} blockWindow={blockWindow} onWindow={setBlockWindow} refresh={() => setRefresh((value) => value + 1)} />
    </div>
    <div className="terminal-tools">
      <LatestRuns result={activity} />
      <section className="panel lookup-panel" aria-labelledby="lookup-heading">
        <div className="panel-heading"><div className="panel-title"><Icon name="search" /><h2 id="lookup-heading">Find a run</h2></div></div>
        <div className="panel-body"><RunLookup /></div>
      </section>
      <Readiness wallet={wallet} deployment={deployment} connect={connect} connecting={connecting} />
    </div>
  </main>;
}
