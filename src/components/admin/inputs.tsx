"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1 text-sm font-medium">{label}{children}</label>;
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-sm font-medium">
      {label}
      <input type="checkbox" role="switch" className="size-6 shrink-0 accent-slate-900" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  return (
    <Row label={label}>
      <select className="field" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {(Object.entries(options) as [T, string][]).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </Row>
  );
}

/** Keeps the value while the finger moves, and saves shortly after it stops. */
function useDraft<T>(value: T, onSave: (value: T) => void) {
  const [draft, setDraft] = useState<T | null>(null);
  const save = useRef(onSave);
  save.current = onSave;
  const unsaved = useRef<T | null>(null);
  unsaved.current = draft;
  useEffect(() => {
    if (draft === null) return;
    const timer = setTimeout(() => {
      save.current(draft);
      setDraft(null);
    }, 400);
    return () => clearTimeout(timer);
  }, [draft]);
  // Changing the tab removes this field. Save what is still waiting.
  useEffect(() => () => {
    if (unsaved.current !== null) save.current(unsaved.current);
  }, []);
  return [draft ?? value, setDraft] as const;
}

export function Range({ label, value, min, max, step, unit = "", onChange }: { label: string; value: number; min: number; max: number; step: number; unit?: string; onChange: (value: number) => void }) {
  const [shown, setDraft] = useDraft(value, onChange);
  return (
    <Row label={`${label}: ${shown}${unit}`}>
      <input type="range" className="h-11 w-full accent-slate-900" min={min} max={max} step={step} value={shown} onChange={(e) => setDraft(Number(e.target.value))} />
    </Row>
  );
}

export function Colour({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const [shown, setDraft] = useDraft(value, onChange);
  return <Row label={label}><input type="color" className="h-11 w-full rounded-xl" value={shown} onChange={(e) => setDraft(e.target.value)} /></Row>;
}

/** A text field with its own Save button, so a half-typed value is never used. */
export function TextSave({ label, value, placeholder, onSave }: { label: string; value: string; placeholder?: string; onSave: (value: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  return (
    <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); onSave(shown.trim()); setDraft(null); }}>
      <div className="min-w-0 flex-1">
        <Row label={label}>
          <input className="field" value={shown} placeholder={placeholder} autoCapitalize="none" autoCorrect="off" spellCheck={false} onChange={(e) => setDraft(e.target.value)} />
        </Row>
      </div>
      <button className="btn" disabled={draft === null || draft.trim() === value}>Save</button>
    </form>
  );
}

/** Makes the picture small in the browser first. Phone photos are too large for the server. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 320 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not read the picture"))), "image/png"));
}

export function LogoPicker({ label, logo, onUpload, onChange }: { label: string; logo: string | null; onUpload: (file: Blob) => Promise<string | null>; onChange: (id: string | null) => void }) {
  const [message, setMessage] = useState("");
  async function pick(file: File | undefined) {
    if (!file) return;
    setMessage("Uploading…");
    try {
      const id = await onUpload(await shrink(file));
      setMessage("");
      if (id) onChange(id);
    } catch {
      setMessage("This file is not a picture that can be used.");
    }
  }
  return (
    <div className="flex items-center gap-3">
      <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-200">
        {logo && <img src={`/api/logo/${logo}`} alt="" className="max-h-full max-w-full object-contain" />}
      </div>
      <div className="min-w-0 flex-1 text-sm">
        <div className="truncate font-medium">{label}</div>
        {message && <div className="text-slate-600">{message}</div>}
      </div>
      <label className="btn btn-light">
        {logo ? "Change" : "Add logo"}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" aria-label={`Logo for ${label}`} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} />
      </label>
      {logo && <button type="button" className="btn btn-light" aria-label={`Remove logo for ${label}`} onClick={() => onChange(null)}>✕</button>}
    </div>
  );
}
