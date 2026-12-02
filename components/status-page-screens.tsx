"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Edit3, Eye, Globe2, LockKeyhole, Plus, Trash2 } from "lucide-react";
import { Button, ConfirmDialog, Dialog, EmptyState, PageHeader, Skeleton, StatusBadge } from "@/components/demo-ui";
import { useDemoStore } from "@/lib/demo-store";

type MonitorOption = { id: string; name: string; status: string };
type StatusPageRecord = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  isPublic: boolean;
  brandName: string | null;
  brandColor: string | null;
  createdAt: string;
  monitors: { monitorId: string; monitor: MonitorOption }[];
};
type StatusPageFormValues = {
  name: string;
  slug: string;
  description: string;
  isPublic: boolean;
  brandName: string;
  brandColor: string;
  monitorIds: string[];
};

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { data?: T; error?: { message?: string } };
  if (!response.ok || result.data === undefined) throw new Error(result.error?.message ?? "The request could not be completed.");
  return result.data;
}

function StatusPageForm({ page, monitors, onSave, onClose }: {
  page?: StatusPageRecord;
  monitors: MonitorOption[];
  onSave: (value: StatusPageFormValues) => Promise<void>;
  onClose: () => void;
}) {
  const [name, setName] = useState(page?.name ?? "");
  const [slug, setSlug] = useState(page?.slug ?? "");
  const [description, setDescription] = useState(page?.description ?? "");
  const [isPublic, setIsPublic] = useState(page?.isPublic ?? true);
  const [brandName, setBrandName] = useState(page?.brandName ?? "");
  const [brandColor, setBrandColor] = useState(page?.brandColor ?? "#17191d");
  const [selected, setSelected] = useState(page?.monitors.map(({ monitorId }) => monitorId) ?? []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const safeSlug = slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
    if (!name.trim() || safeSlug.length < 2) {
      setError("Enter a page name and a valid slug (at least 2 characters).");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onSave({
        name: name.trim(),
        slug: safeSlug,
        description: description.trim(),
        isPublic,
        brandName: brandName.trim(),
        brandColor,
        monitorIds: selected,
      });
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "The status page could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  return <form onSubmit={submit} className="space-y-4">
    <label className="block text-[12px] font-medium">Page name
      <input required value={name} onChange={(event) => setName(event.target.value)} maxLength={120} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[12px]" placeholder="Customer status" />
    </label>
    <label className="block text-[12px] font-medium">Public slug
      <div className="mt-1.5 flex h-10 items-center rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[11px] text-[var(--muted)]"><span>/status/</span><input required value={slug} onChange={(event) => setSlug(event.target.value)} maxLength={63} pattern="[a-zA-Z0-9]+([\-][a-zA-Z0-9]+)*" className="min-w-0 flex-1 bg-transparent px-1 text-[12px] text-[var(--foreground)] outline-none" placeholder="my-status" /></div>
    </label>
    <label className="block text-[12px] font-medium">Description
      <textarea value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} rows={2} className="mt-1.5 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] p-3 text-[12px]" />
    </label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="block text-[12px] font-medium">Brand name
        <input value={brandName} onChange={(event) => setBrandName(event.target.value)} maxLength={80} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[12px]" placeholder={name || "Your company"} />
      </label>
      <label className="block text-[12px] font-medium">Brand color
        <input type="color" value={brandColor} onChange={(event) => setBrandColor(event.target.value)} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] p-1" />
      </label>
    </div>
    <label className="block text-[12px] font-medium">Visibility
      <select value={isPublic ? "public" : "private"} onChange={(event) => setIsPublic(event.target.value === "public")} className="mt-1.5 h-10 w-full rounded-lg border border-[var(--line)] bg-[var(--background)] px-3 text-[12px]"><option value="public">Public — accessible by anyone with the link</option><option value="private">Private — hidden from the public route</option></select>
    </label>
    <fieldset>
      <legend className="mb-2 text-[12px] font-medium">Included monitors</legend>
      {monitors.length ? <div className="max-h-40 space-y-2 overflow-auto rounded-lg border border-[var(--line)] p-3">{monitors.map((monitor) => <label key={monitor.id} className="flex items-center gap-2 text-[11px]"><input type="checkbox" checked={selected.includes(monitor.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, monitor.id] : selected.filter((id) => id !== monitor.id))} />{monitor.name}<span className="ml-auto text-[var(--muted)]">{monitor.status}</span></label>)}</div> : <p className="rounded-lg border border-[var(--line)] p-3 text-[11px] text-[var(--muted)]">Create a monitor before selecting services.</p>}
    </fieldset>
    {error && <p role="alert" className="text-[11px] text-red-500">{error}</p>}
    <div className="flex justify-end gap-2 border-t border-[var(--line)] pt-4"><Button type="button" onClick={onClose}>Cancel</Button><Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving..." : "Save status page"}</Button></div>
  </form>;
}

export function StatusPagesScreen() {
  const { notify } = useDemoStore();
  const [statusPages, setStatusPages] = useState<StatusPageRecord[]>([]);
  const [monitors, setMonitors] = useState<MonitorOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<StatusPageRecord | null>(null);
  const [deleting, setDeleting] = useState<StatusPageRecord | null>(null);
  const [deletingNow, setDeletingNow] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await requestJson<{ pages: StatusPageRecord[]; monitors: MonitorOption[] }>("/api/v1/status-pages");
      setStatusPages(result.pages);
      setMonitors(result.monitors);
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Status pages could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) void load(); });
    return () => { active = false; };
  }, [load]);

  async function save(values: StatusPageFormValues) {
    const result = await requestJson<StatusPageRecord>(
      editing ? `/api/v1/status-pages/${editing.id}` : "/api/v1/status-pages",
      { method: editing ? "PATCH" : "POST", body: JSON.stringify(values) },
    );
    setStatusPages((pages) => [result, ...pages.filter((page) => page.id !== result.id)]);
    setOpen(false);
    setEditing(null);
    notify(editing ? "Status page updated." : "Status page created.");
  }

  async function deleteStatusPage() {
    if (!deleting || deletingNow) return;
    setDeletingNow(true);
    try {
      await requestJson(`/api/v1/status-pages/${deleting.id}`, { method: "DELETE" });
      setStatusPages((pages) => pages.filter((page) => page.id !== deleting.id));
      setDeleting(null);
      notify("Status page deleted.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Status page could not be deleted.");
    } finally {
      setDeletingNow(false);
    }
  }

  return <div>
    <PageHeader eyebrow="Workspace" title="Status pages" description="Share a carefully scoped, public view of selected service health." actions={<Button variant="primary" onClick={() => { setEditing(null); setOpen(true); }}><Plus size={14} />Create status page</Button>} />
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-500/30 bg-red-500/5 p-3 text-[12px] text-red-500">{error}</p>}
    <section className="card overflow-hidden">
      <div className="border-b border-[var(--line)] px-4 py-3"><h2 className="text-[13px] font-semibold">Your pages</h2></div>
      {loading ? <div className="space-y-3 p-5"><Skeleton className="h-16" /><Skeleton className="h-16" /></div> : statusPages.length === 0 ? <EmptyState title="No status pages" description="Create a branded page and select which monitor names and statuses may be shared." action={<Button variant="primary" onClick={() => setOpen(true)}><Plus size={14} />Create status page</Button>} /> : <div className="divide-y divide-[var(--line)]">{statusPages.map((page) => <div key={page.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">{page.isPublic ? <Globe2 size={17} /> : <LockKeyhole size={17} />}</div>
        <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="truncate text-[12px] font-semibold">{page.name}</h3><StatusBadge value={page.isPublic ? "Public" : "Private"} /></div><p className="mt-1 truncate text-[10px] text-[var(--muted)]">{page.description || "No description"} · /status/{page.slug} · {page.monitors.length} monitors</p></div>
          <div className="flex gap-2">{page.isPublic ? <Link href={`/status/${page.slug}`} target="_blank" rel="noopener noreferrer" aria-label={`Preview ${page.name} status page`}><Button><Eye size={13} />Preview</Button></Link> : <Button disabled title="Make the page public before previewing it"><Eye size={13} />Private</Button>}<Button onClick={() => { setEditing(page); setOpen(true); }} aria-label={`Edit ${page.name}`}><Edit3 size={13} />Edit</Button><Button onClick={() => setDeleting(page)} variant="danger" aria-label={`Delete ${page.name}`}><Trash2 size={13} /></Button></div>
      </div>)}</div>}
    </section>
    <Dialog open={open} onClose={() => setOpen(false)} title={editing ? "Edit status page" : "Create status page"} description="Only selected service names, current states, recorded uptime history, and explicitly public incident updates are shown publicly." wide><StatusPageForm key={editing?.id ?? "new"} page={editing ?? undefined} monitors={monitors} onSave={save} onClose={() => setOpen(false)} /></Dialog>
    <ConfirmDialog open={Boolean(deleting)} title="Delete status page?" description={`Delete ${deleting?.name ?? "this page"} and its public URL?`} onClose={() => setDeleting(null)} onConfirm={() => void deleteStatusPage()} />
    {deletingNow && <span className="sr-only" role="status">Deleting status page</span>}
  </div>;
}
