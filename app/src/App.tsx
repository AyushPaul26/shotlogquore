import { useCallback, useEffect, useRef, useState } from "react";
import threatModel from "../../docs/THREAT_MODEL.md?url";
import { WalletHelp } from "./components/Readiness";
import { External, Fingerprint, Icon, IssueView, Link, short } from "./components/Ui";
import { EXPLORER } from "./lib/config";
import { deployment } from "./lib/deployment";
import { explain, type Issue } from "./lib/errors";
import { connectQorex, type Wallet } from "./lib/qorex";
import { History } from "./pages/History";
import { Home } from "./pages/Home";
import { Run } from "./pages/Run";
import { Submit } from "./pages/Submit";

const links = [
  { href: "/", label: "Overview" }, { href: "/submit", label: "Record" },
  { href: "/history", label: "History" }, { href: "/about", label: "About" },
];
const repository = "https://github.com/AyushPaul26/shotlogquore";

function initialTheme() {
  if (typeof window === "undefined") return "dark";
  try { return window.localStorage.getItem("shotlog-theme") === "light" ? "light" : "dark"; }
  catch { return "dark"; }
}

function Wordmark() {
  return <Link href="/" className="wordmark" aria-label="ShotLog home">
    <span className="brand-mark"><Icon name="layers" /></span>ShotLog
  </Link>;
}

function currentPath() {
  return typeof window === "undefined" ? "/" : window.location.pathname.replace(/\/+$/, "") || "/";
}

export function App() {
  const [path, setPath] = useState(currentPath);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [issue, setIssue] = useState<Issue | null>(null);
  const [theme, setTheme] = useState(initialTheme);
  const connectingNow = useRef(false);
  const previousPath = useRef(path);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { window.localStorage.setItem("shotlog-theme", theme); } catch { /* The theme still applies in this tab. */ }
  }, [theme]);

  useEffect(() => {
    const onNavigate = () => setPath(currentPath());
    window.addEventListener("popstate", onNavigate);
    return () => { window.removeEventListener("popstate", onNavigate); };
  }, []);

  useEffect(() => {
    if (previousPath.current === path) return;
    previousPath.current = path;
    window.scrollTo(0, 0);
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [path]);

  useEffect(() => {
    if (!wallet) return;
    const reset = () => {
      setWallet(null);
      setIssue({ message: "The wallet or network changed. Reconnect QoreX to continue." });
    };
    wallet.evm.on?.("accountsChanged", reset);
    wallet.evm.on?.("chainChanged", reset);
    window.addEventListener("qorex_keystorechange", reset);
    return () => {
      wallet.evm.removeListener?.("accountsChanged", reset);
      wallet.evm.removeListener?.("chainChanged", reset);
      window.removeEventListener("qorex_keystorechange", reset);
    };
  }, [wallet]);

  const connect = useCallback(async () => {
    if (connectingNow.current) return;
    connectingNow.current = true;
    setIssue(null);
    setConnecting(true);
    try { setWallet(await connectQorex()); }
    catch (error) { setWallet(null); setIssue(explain(error)); }
    finally { setConnecting(false); connectingNow.current = false; }
  }, []);

  const active = path.startsWith("/run/") ? "/history" : path === "/plan" ? "/submit" : path;
  return <div className="app-shell">
    <a href="#main-content" className="skip-link">Skip to content</a>
    <header className="site-header">
      <div className="header-inner">
        <Wordmark />
        <nav aria-label="Main navigation">
          {links.map(({ href, label }) => <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>{label}</Link>)}
        </nav>
        <div className="header-tools">
          <span className="network-label"><span aria-hidden="true" />Diana testnet</span>
          {wallet ? <details className="wallet-menu"><summary title={wallet.address}><span className="wallet-connected-dot" aria-hidden="true" />{short(wallet.address)}</summary>
            <div className="wallet-popover">
              <p className="caption">Connected with QoreX</p>
              <Fingerprint value={wallet.address} label="EVM account" /><Fingerprint value={wallet.qorAddress} label="QoreX account" />
              <button className="text-button" type="button" onClick={() => { setWallet(null); setIssue(null); }}>Disconnect</button>
            </div>
          </details> : <button type="button" className="button secondary connect-button" onClick={() => void connect()} disabled={connecting}>
            <Icon name="wallet" />{connecting ? "Connecting…" : "Connect QoreX"}
          </button>}
        </div>
      </div>
    </header>
    {issue && <aside className="page wallet-notice" aria-label="Wallet connection"><IssueView issue={issue} /><WalletHelp /></aside>}
    {path === "/" ? <Home wallet={wallet} connect={connect} connecting={connecting} /> :
      path === "/submit" || path === "/plan" ? <Submit key={path} deployment={deployment} wallet={wallet} connect={connect} plan={path === "/plan"} /> :
      path === "/history" ? <History deployment={deployment} /> :
      path === "/about" ? <About /> :
      path.startsWith("/run/") ? <Run key={path} deployment={deployment} locator={path.slice(5)} wallet={wallet} connect={connect} /> :
      <main id="main-content" tabIndex={-1} className="page"><div className="page-heading"><h1>Page not found</h1><Link className="button secondary" href="/">Return home</Link></div></main>}
    <footer className="site-footer"><div className="footer-inner">
      <Wordmark />
      <div className="footer-links"><Link href="/about">About the ledger</Link><External href={repository}>GitHub</External><External href={EXPLORER}>QoreChain Explorer</External></div>
      <button type="button" className="button quiet theme-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
        <Icon name={theme === "dark" ? "sun" : "moon"} />{theme === "dark" ? "Light mode" : "Dark mode"}
      </button>
    </div></footer>
  </div>;
}

function About() {
  return <main id="main-content" tabIndex={-1} className="page page-wide">
    <div className="page-heading"><Link href="/" className="back-link">← Overview</Link><h1>About ShotLog</h1>
      <p>A research ledger for quantum experiment fingerprints on the QoreChain diana testnet.</p></div>
    <div className="form-stack">
      <section className="panel" aria-labelledby="evidence-heading">
        <div className="panel-heading"><div className="panel-title"><span className="icon-tile"><Icon name="layers" /></span><h2 id="evidence-heading">What a record proves</h2></div></div>
        <div className="panel-body reading">
          <p>A confirmed run records a fingerprint signed by an account’s registered ML-DSA-87 key. The ledger records its block and time, plus any later attestations from other accounts.</p>
          <p>Hardware, job details and results are claims by the signer. An attestation records another account’s verdict. The ledger cannot independently establish where or whether an experiment ran.</p>
          <p>The author hash chain checks the order and completeness of submitted records. Runs that never reach ShotLog leave no trace here.</p>
        </div>
      </section>
      <section className="panel" aria-labelledby="artifacts-heading">
        <div className="panel-heading"><div className="panel-title"><span className="icon-tile"><Icon name="lock" /></span><h2 id="artifacts-heading">Files and review</h2></div></div>
        <div className="panel-body reading">
          <p>The circuit, counts and manifest files are processed locally. Share those files separately so another researcher can compare their fingerprints with the ledger.</p>
          <p>The sampling comparison uses measured counts and shows the 99% bound and pooled chi-square p-value. The replicator makes the final choice.</p>
          <p><External href={threatModel}>ShotLog threat model</External></p>
          <p>Audit reports are pending.</p>
        </div>
      </section>
    </div>
  </main>;
}
