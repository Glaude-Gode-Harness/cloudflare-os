import { useCallback, useEffect, useRef, useState } from "react";
import type { RpcStub } from "capnweb";
import { Popover, useKumoToastManager } from "@cloudflare/kumo";
import { Archive } from "@phosphor-icons/react";
import type {
  Overseer,
  UploadDispositionCounts,
  WorkspaceArtifact,
} from "@gadgets/workshop-shared/api";

/**
 * The upload disclosure's bin, now the one bin for the unified workspace artifact ledger: a
 * visible count of the workspace's uploads AND published agent artifacts that opens a non-modal
 * list of the rows — file, kind, classification, disposition and location — and turns a secrets
 * match into a flagged notice naming where the file is, never deleting it and never offering
 * delete (spec §4, §5). `flagged` is identified, still readable, owner notified; `quarantined` is
 * the separate state (moved, read restricted) the enum carries for later. The count is live
 * through the workspace metadata's `artifacts` counts (the unified ledger's counts, uploads
 * included); the rows are fetched from `Overseer.listWorkspaceArtifacts()`.
 */
export type UploadBinProps = {
  overseer: RpcStub<Overseer>;
  counts?: UploadDispositionCounts;
};

const EMPTY_COUNTS: UploadDispositionCounts = {
  pending: 0, kept: 0, flagged: 0, quarantined: 0, deleted: 0, total: 0,
};

const fileLabel = (row: WorkspaceArtifact) => row.name ?? row.path;

/**
 * "3 files kept, 1 flagged, 0 deleted", with ", N quarantined" when any are quarantined and
 * ", N pending" when any are pending.
 */
export const uploadDispositionSummary = (counts: UploadDispositionCounts): string => {
  const quarantined = counts.quarantined > 0 ? `, ${counts.quarantined} quarantined` : "";
  const line = `${counts.kept} files kept, ${counts.flagged} flagged${quarantined}, ` +
    `${counts.deleted} deleted`;
  return counts.pending > 0 ? `${line}, ${counts.pending} pending` : line;
};

const countRows = (rows: WorkspaceArtifact[]): UploadDispositionCounts => {
  const counts: UploadDispositionCounts = { ...EMPTY_COUNTS };
  for (const row of rows) {
    counts.total++;
    counts[row.disposition]++;
  }
  return counts;
};

const countsKeyOf = (counts: UploadDispositionCounts | undefined): string => {
  if (!counts) return "";
  return `${counts.pending}/${counts.kept}/${counts.flagged}/${counts.quarantined}/` +
    `${counts.deleted}/${counts.total}`;
};

export const UploadBin = ({ overseer, counts }: UploadBinProps) => {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<WorkspaceArtifact[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toasts = useKumoToastManager();
  const toastsRef = useRef(toasts);
  toastsRef.current = toasts;
  // Which flagged rows have already told the owner where they are. A new match is announced once
  // (non-modal), and the row stays in the bin as the durable receipt.
  const announced = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      const list = await overseer.listWorkspaceArtifacts();
      setRows(list);
      setError(null);
      for (const row of list) {
        if (row.disposition !== "flagged" || announced.current.has(row.id)) continue;
        announced.current.add(row.id);
        const pattern = row.secretMatch ? ` (matched ${row.secretMatch.patternClass})` : "";
        toastsRef.current.add({
          title: "Upload flagged — kept, not deleted",
          description: `${fileLabel(row)} is flagged at ${row.location}${pattern}. ` +
            `Path: ${row.path}. It is kept and still readable.`,
          variant: "warning",
        });
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to list uploads.");
    }
  }, [overseer]);

  const countsKey = countsKeyOf(counts);
  useEffect(() => {
    void load();
  }, [load, countsKey]);

  const effective = counts ?? (rows ? countRows(rows) : EMPTY_COUNTS);
  const summary = uploadDispositionSummary(effective);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={
          <button
            type="button"
            aria-label={
              `Uploads and artifacts: ${effective.total}, ${effective.flagged} flagged, ` +
              `${effective.quarantined} quarantined`
            }
            title="Uploads, artifacts and what became of them"
            className="relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-kumo-subtle transition-colors duration-150 hover:bg-kumo-tint hover:text-kumo-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kumo-contrast active:scale-[0.96]"
          >
            <Archive size={16} aria-hidden="true" />
            <span className="text-[12px] leading-4 font-medium tabular-nums">{effective.total}</span>
            {(effective.flagged > 0 || effective.quarantined > 0) && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-0.5 h-1.5 w-1.5 rounded-full bg-kumo-warning"
              />
            )}
          </button>
        }
      />
      <Popover.Content
        align="end"
        sideOffset={8}
        positionMethod="fixed"
        className="!z-[1100] !w-[min(420px,calc(100vw-24px))]"
      >
        <Popover.Title>Uploads and artifacts</Popover.Title>
        <Popover.Description>{summary}</Popover.Description>
        {error !== null && <p role="alert" className="mt-2 text-kumo-danger">{error}</p>}
        {rows === null && error === null && <p className="mt-2">Loading…</p>}
        {rows !== null && rows.length === 0 && (
          <p className="mt-2">No uploads or artifacts yet.</p>
        )}
        {rows !== null && rows.length > 0 && (
          <ul className="mt-2 flex max-h-[min(60vh,480px)] flex-col gap-2 overflow-auto">
            {rows.map((row) => (
              <li
                key={row.id}
                className="rounded-md border border-kumo-line p-2 text-[12px] leading-4"
              >
                <div className="font-medium break-all text-kumo-default">{fileLabel(row)}</div>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-kumo-subtle">
                  <dt>Kind</dt>
                  <dd className="break-words">{row.kind}</dd>
                  {row.kind === "artifact" && (
                    <>
                      <dt>Producer</dt>
                      <dd className="break-all">{row.producer.name ?? row.producer.id}</dd>
                    </>
                  )}
                  <dt>Classification</dt>
                  <dd className="break-words">{row.classification}</dd>
                  <dt>Disposition</dt>
                  <dd className="break-words">{row.disposition}</dd>
                  <dt>Location</dt>
                  <dd className="break-all">{row.location}</dd>
                  <dt>Path</dt>
                  <dd className="break-all">{row.path}</dd>
                </dl>
                {row.disposition === "flagged" && (
                  <p className="mt-1 text-kumo-warning">
                    Flagged
                    {row.secretMatch ? ` (matched ${row.secretMatch.patternClass})` : ""}: kept
                    at {row.location}; still readable; not deleted.
                  </p>
                )}
                {row.disposition === "quarantined" && (
                  <p className="mt-1 text-kumo-danger">
                    Quarantined
                    {row.secretMatch ? ` (matched ${row.secretMatch.patternClass})` : ""}: moved,
                    read restricted; not deleted.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Popover.Content>
    </Popover>
  );
};
