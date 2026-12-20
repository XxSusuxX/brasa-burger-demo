"use client";

import React from "react";

export const inputCls =
  "w-full rounded-xl border border-cream/15 bg-coal px-3.5 py-2.5 text-cream placeholder:text-sand/50 outline-none focus:border-brasa focus:ring-2 focus:ring-brasa/30";
export const labelCls = "mb-1.5 block text-sm font-semibold text-sand";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-brasa px-5 py-2.5 font-extrabold text-[#1c1005] transition hover:bg-brasa2 disabled:cursor-not-allowed disabled:opacity-40";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border border-cream/20 px-5 py-2.5 font-bold text-cream transition hover:border-brasa hover:text-brasa2 disabled:cursor-not-allowed disabled:opacity-40";
export const cardCls = "rounded-2xl border border-cream/10 bg-panel p-5";

export function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className={labelCls}>{label}</span>
      {children}
    </label>
  );
}

export function Modal({
  title,
  onClose,
  children,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className={`max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl border border-cream/15 bg-panel p-5 sm:rounded-3xl sm:p-6 ${
          wide ? "sm:max-w-2xl" : "sm:max-w-lg"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h3 className="text-lg font-extrabold">{title}</h3>
          <button
            onClick={onClose}
            aria-label="Fechar"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-cream/20 text-lg leading-none hover:border-brasa hover:text-brasa2"
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-cream/20 bg-panel/60 px-5 py-10 text-center">
      <p className="font-bold">{title}</p>
      {hint && <p className="mt-1 text-sm text-sand">{hint}</p>}
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="fixed bottom-24 left-1/2 z-[90] -translate-x-1/2 rounded-full bg-cream px-5 py-3 font-extrabold text-[#1c1005] shadow-2xl sm:bottom-8">
      {message}
    </div>
  );
}

export function useToast(): [string | null, (msg: string) => void] {
  const [message, setMessage] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = React.useCallback((msg: string) => {
    setMessage(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(null), 2600);
  }, []);
  return [message, show];
}
