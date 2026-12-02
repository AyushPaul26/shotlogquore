import { useEffect, useId, useState, type AnchorHTMLAttributes, type ReactNode } from "react";
import type { Hex } from "viem";
import { EXPLORER } from "../lib/config";
import { explain, type Issue } from "../lib/errors";

export function navigate(path: string) {
  if (`${window.location.pathname}${window.location.search}` !== path) {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }
}

export function Link({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return <a {...props} href={href} onClick={(event) => {
    if (event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey || props.target) return;
    event.preventDefault();
    navigate(href);
  }}>{children}</a>;
}

export function External({ href, children }: { href: string; children: ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer">{children}<Icon name="external" /></a>;
}

export function ExplorerLink({ hash }: { hash: Hex }) {
  return <External href={`${EXPLORER}/tx/${hash}`}>Open in QoreChain Explorer</External>;
}

export function Icon({ name }: { name: "search" | "wallet" | "plus" | "lock" | "layers" | "file" | "upload" | "clock" | "sun" | "moon" | "arrow" | "external" }) {
  return <span className={`icon icon-${name}`} aria-hidden="true" />;
}

export function IssueView({ issue }: { issue: Issue }) {
  return <div className="notice error" role="alert">
    <p>{issue.message}</p>
    {issue.detail && issue.detail !== issue.message && <details><summary>Technical details</summary><pre>{issue.detail}</pre></details>}
  </div>;
}

export function short(value: string) {
  return value.length > 24 ? `${value.slice(0, 12)}…${value.slice(-8)}` : value;
}

export function Fingerprint({ value, label = "fingerprint" }: { value: string; label?: string }) {
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => { setCopy("idle"); }, [value]);
  async function copyValue() {
    try { await navigator.clipboard.writeText(value); setCopy("copied"); }
    catch { setCopy("failed"); }
  }
  return <span className="fingerprint">
    <code title={value} aria-label={value}>{copy === "failed" ? value : short(value)}</code>
    <button type="button" className="copy" aria-label={`Copy ${label}`} onClick={copyValue}>{copy === "copied" ? "Copied" : "Copy"}</button>
    <span className="sr-only" role="status">{copy === "copied" ? `${label} copied.` : copy === "failed" ? "Copy is unavailable. Select the full value to copy it." : ""}</span>
  </span>;
}

export function FileInput({ label, hint, file, onChange, id, disabled = false }: {
  label: string; hint: string; file: File | null; onChange: (file: File | null) => void; id?: string; disabled?: boolean;
}) {
  const inputId = useId();
  const hintId = useId();
  const [dragging, setDragging] = useState(false);
  return <div className="file-field" id={id}>
    <label className={`file-picker${dragging ? " dragging" : ""}`} htmlFor={inputId}
      onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled && event.dataTransfer.files[0]) onChange(event.dataTransfer.files[0]);
      }}>
      <input className="sr-only" type="file" id={inputId} disabled={disabled} aria-describedby={hintId}
        onChange={(event) => { if (event.target.files?.[0]) onChange(event.target.files[0]); event.target.value = ""; }} />
      <span className="file-icon"><Icon name="upload" /></span>
      <span className="file-copy"><strong>{label}</strong><span id={hintId}>{file ? file.name : hint}</span></span>
      <span className="file-browse" aria-hidden="true">{file ? "Replace" : "Browse"}</span>
    </label>
    {file && <button type="button" className="text-button" disabled={disabled} onClick={() => onChange(null)}>Remove {label.toLowerCase()}</button>}
  </div>;
}

export type Resource<T> = { status: "loading" | "idle" } | { status: "error"; issue: Issue } | { status: "ready"; value: T };

export function useResource<T>(load: ((signal: AbortSignal) => Promise<T>) | null): Resource<T> {
  const [result, setResult] = useState<{ load: typeof load; resource: Resource<T> }>();
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    void load(controller.signal).then(
      (value) => { if (!controller.signal.aborted) setResult({ load, resource: { status: "ready", value } }); },
      (error: unknown) => { if (!controller.signal.aborted) setResult({ load, resource: { status: "error", issue: explain(error) } }); },
    );
    return () => { controller.abort(); };
  }, [load]);
  return !load ? { status: "idle" } : result?.load === load ? result.resource : { status: "loading" };
}

export function saveJson(filename: string, json: string) {
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => { URL.revokeObjectURL(url); }, 1000);
}
