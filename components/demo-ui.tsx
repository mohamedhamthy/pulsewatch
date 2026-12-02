"use client";

import Link from "next/link";
import { AlertTriangle, Check, ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: string; actions?: React.ReactNode }) {
  return <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div>{eyebrow && <p className="mb-1 text-[11px] font-medium text-[var(--muted)]">{eyebrow}</p>}<h1 className="text-[24px] font-semibold tracking-tight">{title}</h1>{description && <p className="mt-1.5 text-[12px] text-[var(--muted)]">{description}</p>}</div>{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}</div>;
}

export function DemoNotice() {
  return <div className="mb-4 rounded-lg border border-[color-mix(in_srgb,var(--accent)_30%,var(--line))] bg-[var(--accent-soft)] px-3 py-2 text-[11px] text-[var(--muted)]"><strong className="mr-2 text-[var(--foreground)]">DEMO</strong>Changes are stored in this browser only. No live checks, email, or backend updates occur.</div>;
}

export function Button({ children, variant = "secondary", size = "md", className = "", ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; size?: "sm" | "md"; className?: string }) {
  const styles = variant === "primary" ? "border-transparent bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)]" : variant === "danger" ? "border-transparent bg-[var(--danger-soft)] text-[var(--danger)] hover:brightness-95" : variant === "ghost" ? "border-transparent bg-transparent text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--foreground)]" : "border-[var(--line)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--surface-hover)]";
  const sizing = size === "sm" ? "min-h-8 rounded-[8px] px-2.5 text-[11px]" : "min-h-9 rounded-[var(--radius-control)] px-3 text-[12px]";
  return <button {...props} className={`focus-ring inline-flex items-center justify-center gap-2 border font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${sizing} ${styles} ${className}`}>{children}</button>;
}

export function Select({ className = "", ...props }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <span className="relative inline-flex"><select {...props} className={`field min-h-9 appearance-none py-2 pl-3 pr-8 ${className}`} /><ChevronDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted)]" /></span>;
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`field ${props.className ?? ""}`} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`field min-h-24 resize-y py-2.5 ${props.className ?? ""}`} />;
}

export function Card({ className = "", children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`card ${className}`}>{children}</div>;
}

export function TableContainer({ className = "", children, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div {...props} className={`max-w-full overflow-x-auto ${className}`}>{children}</div>;
}

export function Skeleton({ className = "", ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" {...props} className={`animate-pulse rounded-lg bg-[var(--surface-hover)] ${className}`} />;
}

export function Tooltip({ label, children }: { label: string; children: React.ReactNode }) {
  return <span className="group relative inline-flex">
    {children}
    <span role="tooltip" className="pointer-events-none absolute left-1/2 top-full z-[80] mt-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-[var(--line)] bg-[var(--surface-raised)] px-2 py-1 text-[10px] text-[var(--foreground)] opacity-0 shadow-[var(--shadow-popover)] transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">{label}</span>
  </span>;
}

export function Tabs({ value, items, onChange, label }: { value: string; items: readonly { value: string; label: string }[]; onChange: (value: string) => void; label: string }) {
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (!items.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const activeIndex = items.findIndex((item) => item.value === value);
    const nextIndex = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : (activeIndex + (event.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
    const next = items[nextIndex];
    onChange(next.value);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }
  return <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg border border-[var(--line)] bg-[var(--surface)] p-1">
    {items.map((item) => <button key={item.value} type="button" role="tab" aria-selected={value === item.value} tabIndex={value === item.value ? 0 : -1} onClick={() => onChange(item.value)} className={`focus-ring whitespace-nowrap rounded-md px-3 py-1.5 text-[11px] font-medium transition-colors ${value === item.value ? "bg-[var(--accent-soft)] text-[var(--foreground)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--foreground)]"}`}>{item.label}</button>)}
  </div>;
}

export function DropdownMenu({ label, trigger, triggerClassName = "", children, align = "right" }: { label: string; trigger: React.ReactNode; triggerClassName?: string; children: React.ReactNode; align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: MouseEvent | KeyboardEvent) {
      if (event instanceof KeyboardEvent && event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event instanceof MouseEvent && !rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", dismiss);
    document.addEventListener("keydown", dismiss);
    const timer = window.setTimeout(() => menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("mousedown", dismiss);
      document.removeEventListener("keydown", dismiss);
    };
  }, [open]);
  function onMenuKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    const offset = event.key === "ArrowDown" ? 1 : -1;
    items[(currentIndex + offset + items.length) % items.length]?.focus();
  }
  return <div ref={rootRef} className="relative">
    <button ref={triggerRef} type="button" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((current) => !current)} className={`focus-ring ${triggerClassName}`}>{trigger}</button>
    {open && <div ref={menuRef} role="menu" aria-label={label} onKeyDown={onMenuKeyDown} onClick={(event) => { if ((event.target as HTMLElement).closest('[role="menuitem"]')) setOpen(false); }} className={`popover-surface absolute top-full z-[70] mt-2 w-64 rounded-xl p-1.5 ${align === "right" ? "right-0" : "left-0"}`}>{children}</div>}
  </div>;
}

export function MenuItemLink({ href, children, onClick, className = "" }: { href: string; children: React.ReactNode; onClick?: () => void; className?: string }) {
  return <Link href={href} role="menuitem" onClick={onClick} className={`focus-ring flex min-h-9 items-center rounded-lg px-3 py-2 text-[12px] text-[var(--foreground)] transition-colors hover:bg-[var(--surface-hover)] ${className}`}>{children}</Link>;
}

export function Toast({ message }: { message: string }) {
  if (!message) return null;
  return <div role="status" aria-live="polite" className="popover-surface fixed bottom-5 right-5 z-[90] flex max-w-[calc(100vw-2rem)] items-start gap-2 rounded-xl px-4 py-3 text-[13px] text-[var(--foreground)]"><Check size={16} className="mt-0.5 shrink-0 text-[var(--success)]" />{message}</div>;
}

export function Dialog({ open, title, description, onClose, children, wide = false }: { open: boolean; title: string; description?: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const dialogRef = useRef<HTMLElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'));
      if (!items.length) { event.preventDefault(); dialogRef.current.focus(); return; }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    const timer = window.setTimeout(() => dialogRef.current?.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled), select:not(:disabled), textarea:not(:disabled)')?.focus(), 0);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("keydown", onKeyDown);
      previouslyFocused?.focus();
    };
  }, [open]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="dialog-title" className={`card max-h-[92vh] w-full overflow-y-auto rounded-b-none p-5 shadow-[var(--shadow-popover)] sm:rounded-xl ${wide ? "max-w-2xl" : "max-w-lg"}`}>
        <div className="mb-5 flex items-start justify-between gap-4"><div><h2 id="dialog-title" className="text-[16px] font-semibold">{title}</h2>{description && <p className="mt-1 text-[12px] text-[var(--muted)]">{description}</p>}</div><button onClick={onClose} className="rounded-md p-1 text-[var(--muted)] hover:bg-[var(--background)]" aria-label="Close dialog"><X size={17} /></button></div>
        {children}
      </section>
    </div>
  );
}

export function ConfirmDialog({ open, title, description, confirmLabel = "Delete", onConfirm, onClose }: { open: boolean; title: string; description: string; confirmLabel?: string; onConfirm: () => void; onClose: () => void }) {
  return <Dialog open={open} title={title} description={description} onClose={onClose}><div className="flex gap-3 rounded-lg bg-amber-500/10 p-3 text-[12px] text-[var(--muted)]"><AlertTriangle size={17} className="shrink-0 text-amber-500" />This action only changes your local demo data.</div><div className="mt-5 flex justify-end gap-2"><Button onClick={onClose}>Cancel</Button><Button variant="danger" onClick={onConfirm}>{confirmLabel}</Button></div></Dialog>;
}

export function StatusBadge({ value }: { value: string }) {
  const normalized = value.toLowerCase();
  const color = normalized === "operational" || normalized === "resolved" || normalized === "public" || normalized === "read"
    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
    : normalized === "down" || normalized === "critical" ? "bg-red-500/10 text-red-500"
    : normalized === "paused" || normalized === "private" || normalized === "major" ? "bg-slate-500/10 text-slate-500"
    : "bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-semibold ${color}`}>{normalized === "operational" || normalized === "resolved" ? <Check size={11} /> : null}{value}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <div className="grid min-h-56 place-items-center p-8 text-center"><div><div className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-[var(--background)] text-[var(--muted)]"><AlertTriangle size={18} /></div><h3 className="mt-3 text-[14px] font-semibold">{title}</h3><p className="mx-auto mt-1 max-w-sm text-[12px] text-[var(--muted)]">{description}</p>{action && <div className="mt-4">{action}</div>}</div></div>;
}
