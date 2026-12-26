"use client";

import { useId, useState } from "react";
import { NETWORK_MESSAGE } from "@/lib/client-api";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="form-label">
        {label}
      </label>
      {children(id)}
      {hint && <p className="form-hint">{hint}</p>}
    </div>
  );
}

export function NumberField(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  step?: string;
  min?: number;
  max?: number;
}) {
  return (
    <Field label={props.label} hint={props.hint}>
      {(id) => (
        <input
          id={id}
          type="number"
          inputMode="decimal"
          className="form-input"
          value={props.value}
          step={props.step ?? "any"}
          min={props.min}
          max={props.max}
          onChange={(e) => props.onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

export function Check({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-2 text-sm">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-1" />
        <span>{label}</span>
      </label>
      {hint && <p className="form-hint">{hint}</p>}
    </div>
  );
}

export function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1 text-sm border-b border-line last:border-0">
      <span className="text-ink-soft">{label}</span>
      <span className={strong ? "font-semibold text-ink" : "text-ink"}>{value}</span>
    </div>
  );
}

export function ErrorNote({ message, details }: { message: string; details?: string[] }) {
  return (
    <div role="alert" className="note note-error">
      <p>{message}</p>
      {details && details.length > 0 && (
        <ul className="list-disc ml-5 mt-1">
          {details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function money(value: number, currency = "EUR", decimals = 0): string {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency, minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(value);
}

export function ageText(years: number, months: number): string {
  return months ? `${years} years ${months} months` : `${years} years`;
}

export interface ApiFailure {
  message: string;
  details?: string[];
}

/** POST JSON to a calculator route; returns data or throws ApiFailure. */
export async function post<T>(url: string, body: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    const failure: ApiFailure = { message: `The calculation did not run. ${NETWORK_MESSAGE}` };
    throw failure;
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    const failure: ApiFailure = {
      message: json.error?.message ?? (typeof json.error === "string" ? json.error : "The calculation failed"),
      details: json.error?.details,
    };
    throw failure;
  }
  return json.data as T;
}

/** Saves a calculation into "My pensions" through the given function and shows the outcome. */
export function SaveButton({ onSave, label = "Save to my pensions", doneText = "Saved. You will find it under My pensions." }: { onSave: () => Promise<void>; label?: string; doneText?: string }) {
  const [state, setState] = useState<"idle" | "saving" | "saved" | "failed">("idle");
  const [message, setMessage] = useState("");
  return (
    <div>
      <button
        type="button"
        className="btn-ghost"
        disabled={state === "saving"}
        onClick={async () => {
          setState("saving");
          try {
            await onSave();
            setState("saved");
            setMessage(doneText);
          } catch (e) {
            setState("failed");
            setMessage(e instanceof Error ? e.message : "Saving failed");
          }
        }}
      >
        {state === "saving" ? "Saving..." : label}
      </button>
      {state !== "idle" && state !== "saving" && (
        <p role="status" className={state === "saved" ? "form-hint" : "note note-error mt-2"}>
          {message}
        </p>
      )}
    </div>
  );
}
