import { Readiness } from "../components/Readiness";
import { RunLookup } from "../components/RunLookup";
import { Fingerprint, Icon, Link } from "../components/Ui";
import { deployment, deploymentError } from "../lib/deployment";
import type { Wallet } from "../lib/qorex";

export function Home({ wallet, connect, connecting }: { wallet: Wallet | null; connect: () => void; connecting: boolean }) {
  return <main id="main-content" tabIndex={-1} className="page home-page">
    <section className="home-hero" aria-labelledby="hero-title">
      <div className="hero-art" aria-hidden="true" />
      <div className="hero-copy">
        <p className="eyebrow">Quantum research ledger</p>
        <h1 id="hero-title">Quantum experiments,<br /><span>on the record.</span></h1>
        <p className="hero-lead">Sign your experiment fingerprints, verify shared files, and record independent replications on QoreChain.</p>
        <div className="actions hero-actions">
          <Link className="button primary" href="/submit"><Icon name="plus" />Record a run</Link>
          <Link className="button secondary" href="/history">Browse ledger</Link>
        </div>
      </div>
      <div className="hero-spec"><Icon name="lock" /><span>ML-DSA-87 signatures</span></div>
    </section>

    <section className="workspace" aria-labelledby="workspace-heading">
      <div className="section-heading">
        <h2 id="workspace-heading">Research workspace</h2>
        {deploymentError ? <p className="ledger-status" role="status">{deploymentError}</p> : deployment &&
          <div className="ledger-status configured"><span>Contract</span><Fingerprint value={deployment.address} label="contract address" /></div>}
      </div>
      <div className="workspace-grid">
        <section className="panel home-lookup" aria-labelledby="lookup-heading">
          <div className="panel-heading">
            <div className="panel-title"><span className="icon-tile"><Icon name="search" /></span><h2 id="lookup-heading">Find a run</h2></div>
          </div>
          <div className="panel-body">
            <p className="muted">Open a record to verify its files or attest to a replication.</p>
            <RunLookup />
          </div>
        </section>
        <Readiness wallet={wallet} deployment={deployment} connect={connect} connecting={connecting} />
      </div>
    </section>

    <section className="ledger-primer" aria-label="How ShotLog works">
      <div><span className="icon-tile"><Icon name="clock" /></span><div><h2>Plan before you run</h2>
        <p>Timestamp your circuit and settings with a <Link href="/plan">plan commitment</Link>.</p></div></div>
      <div><span className="icon-tile"><Icon name="lock" /></span><div><h2>Keep research files local</h2>
        <p>Your browser computes the fingerprints. Share the original files directly with reviewers.</p></div></div>
      <div><span className="icon-tile"><Icon name="layers" /></span><div><h2>Record a replication</h2>
        <p>Independent researchers can attach a signed verdict and their own result fingerprint.</p></div></div>
    </section>
  </main>;
}
