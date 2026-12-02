import { useId, useState, type FormEvent } from "react";
import { validRunLocator } from "../lib/chain";
import { navigate } from "./Ui";

export function RunLookup() {
  const [locator, setLocator] = useState("");
  const [invalid, setInvalid] = useState(false);
  const input = useId();
  const help = useId();

  function lookUp(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = locator.trim().toLowerCase();
    if (!validRunLocator(value)) { setInvalid(true); return; }
    setInvalid(false);
    navigate(`/run/${value}`);
  }

  return <form className="lookup-form" onSubmit={lookUp} noValidate>
    <label className="field" htmlFor={input}><span>Run ID or transaction hash</span></label>
    <div className="inline-form"><input id={input} className="mono" value={locator} autoComplete="off" spellCheck={false} placeholder="e.g. 42 or 0x…"
      aria-invalid={invalid || undefined} aria-describedby={invalid ? help : undefined}
      onChange={(event) => { setLocator(event.target.value); setInvalid(false); }} />
    <button type="submit" className="button secondary">Open run</button></div>
    {invalid && <p id={help} className="input-error" role="alert">Enter a positive run ID or a full EVM transaction hash.</p>}
  </form>;
}
