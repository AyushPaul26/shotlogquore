import { useCallback, useState } from "react";
import { formatEther } from "viem";
import { client, keyStatus } from "../lib/chain";
import { FAUCET, FIRST_TRANSACTION, WALLET_GUIDE, WINDOW_GUIDE, type Deployment } from "../lib/config";
import { canSign, type Wallet } from "../lib/qorex";
import { isScopedTo, readWindow } from "../lib/rest";
import { External, Fingerprint, Icon, useResource } from "./Ui";

export function WalletHelp() {
  return <details className="wallet-help">
    <summary>Set up QoreX on diana</summary>
    <ol>
      <li>Install the extension or open the page over HTTPS inside the QoreX phone app.</li>
      <li>In the extension, tap the version at the bottom seven times, then choose <strong>Switch to testnet (diana)</strong>. On the phone, enable Developer mode and choose <strong>Use testnet (developers)</strong> in Settings.</li>
      <li>Select a funded coin-60 account with an ML-DSA-87 key and proof of possession.</li>
    </ol>
    <p><External href={WALLET_GUIDE}>QoreX installation guide</External></p>
  </details>;
}

export function Readiness({ wallet, deployment, connect, connecting }: {
  wallet: Wallet | null; deployment: Deployment | null; connect: () => void; connecting: boolean;
}) {
  const [refresh, setRefresh] = useState(0);
  const load = useCallback(async () => {
    if (!wallet) return null;
    const [key, balance, window] = await Promise.allSettled([
      keyStatus(wallet.address), client.getBalance({ address: wallet.address }), readWindow(wallet.qorAddress),
    ]);
    return { key, balance, window };
  }, [wallet, refresh]);
  const result = useResource(wallet ? load : null);
  const data = result.status === "ready" ? result.value : null;
  const key = data?.key.status === "fulfilled" ? data.key.value : null;
  const balance = data?.balance.status === "fulfilled" ? data.balance.value : null;
  const window = data?.window.status === "fulfilled" ? data.window.value : null;
  const scoped = deployment && window && isScopedTo(window, deployment.address);
  return <section className="panel readiness" aria-labelledby="readiness-title">
    <div className="panel-heading">
      <div className="panel-title"><span className="icon-tile"><Icon name="wallet" /></span><h2 id="readiness-title">Wallet readiness</h2></div>
      <span className={`status-tag${wallet ? " success-tag" : ""}`}>{wallet ? "Connected" : "Disconnected"}</span>
    </div>
    <div className="panel-body">
      {!wallet ? <>
        <p className="muted">Check your signing key, balance and transaction permissions.</p>
        <button type="button" className="button secondary" onClick={connect} disabled={connecting}>{connecting ? "Connecting…" : "Connect QoreX"}</button>
      </> : <>
        <p className="caption">QoreX account</p>
        <Fingerprint value={wallet.qorAddress} label="QoreX address" />
        {!canSign(wallet) && <p className="notice">This QoreX version needs message signing support. <External href={WALLET_GUIDE}>Update QoreX</External>.</p>}
        {result.status === "loading" && <p role="status">Checking diana…</p>}
        {data && <dl className="readiness-list">
          <div><dt>ML-DSA-87 key</dt><dd>{!key ? "Unavailable" : key.registered && key.algorithm === 1 ? "Registered" : key.registered ? "Wrong algorithm" : "Registration required"}</dd></div>
          <div><dt>Proof of possession</dt><dd>{!key ? "Unavailable" : key.proven ? "Proven" : "Required"}</dd></div>
          <div><dt>Balance</dt><dd>{balance === null ? "Unavailable" : `${formatEther(balance)} QOR`}</dd></div>
          <div><dt>EVM window</dt><dd>{!window ? "Unavailable" : !window.live ? "Closed" : scoped ? "Scoped to ShotLog" : "Scope needs review"}</dd></div>
          {window?.live && <>
            <div><dt>Remaining transactions</dt><dd>{window.remainingTxs.toString()}{window.remainingTxs < 2n && " (low)"}</dd></div>
            <div><dt>Remaining blocks</dt><dd>{window.remainingBlocks.toString()}</dd></div>
            <div><dt>Remaining value</dt><dd>{window.remainingValue.toString()} uqor</dd></div>
          </>}
        </dl>}
        {key && (!key.registered || !key.proven || key.algorithm !== 1) && <p><External href={FIRST_TRANSACTION}>Register and prove your ML-DSA-87 key</External>.</p>}
        {balance === 0n && <p><External href={FAUCET}>Request diana funds</External> once every 24 hours.</p>}
        {data && !scoped && <p>{!window ? "Check window status in QoreX or the CLI." : "Set a window that allows only the deployed ShotLog address."} <External href={WINDOW_GUIDE}>Window setup</External>.</p>}
        <button type="button" className="text-button" disabled={result.status === "loading"} onClick={() => setRefresh(refresh + 1)}>Refresh readiness</button>
      </>}
      <WalletHelp />
    </div>
  </section>;
}
