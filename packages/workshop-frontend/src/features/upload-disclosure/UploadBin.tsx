import { useCallback, useEffect, useRef, useState } from "react";
import type { RpcStub } from "capnweb";
import { Popover, useKumoToastManager } from "@cloudflare/kumo";
import { Archive } from "@phosphor-icons/react";
import type {
  ChatUploadDisposition,
  Overseer,
  UploadDispositionCounts,
} from "@gadgets/workshop-shared/api";

/**
 * The upload disclosure's bin: a visible count of the workspace's uploads that opens a non-modal
 * list of the rows — file, classification, disposition and location — and turns a secrets match
 * into a quarantine notice naming where the file is, never deleting it and never offering delete
 * (spec §4, §5). The count is live through the workspace metadata's `uploads` counts; the rows are
 * fetched from `Overseer.listUploadDispositions()`.
 */
export type UploadBinProps = {
  overseer: RpcStub<Overseer>;
  counts?: UploadDispositionCounts;
};

const EMPTY_COUNTS: UploadDispositionCounts = {
  pending: 0, kept: 0, quarantined: 0, deleted: 0, total: 0,
};

const fileLabel = (row: ChatUploadDisposition) => row.name ?? row.path;

/** "3 files kept, 1 quarantined, 0 deleted" (with pending appended when any). */
export const uploadDispositionSummary = (counts: UploadDispositionCounts): string => {
  const line = `${counts.kept} files kept, ${counts.quarantined} quarantined, ` +
    `${counts.deleted} deleted`;
  return counts.pending > 0 ? `${line}, ${counts.pending} pending` : line;
};

const countRows = (rows: ChatUploadDisposition[]): UploadDispositionCounts => {
  const counts: UploadDispositionCounts = { ...EMPTY_COUNTS };
  for (const row of rows) {
    counts.total++;
    counts[row.disposition]++;
  }
  return counts;
};

const countsKeyOf = (counts: UploadDispositionCounts | undefined): string => {
  if (!counts) return "";
  return `${counts.pending}/${counts.kept}/${counts.quarantined}/${counts.deleted}/${counts.total}`;
};

export const UploadBin = ({ overseer, counts }: UploadBinProps) => {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<ChatUploadDisposition[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toasts = useKumoToastManager();
  const toastsRef = useRef(toasts);
  toastsRef.current = toasts;
  // Which quarantined rows have already told the owner where they are. A new match is announced
  // once (non-modal), and the row stays in the bin as the durable receipt.
  const announced = useRef(new Set<string>());

  const load = useCallback(async () => {
    try {
      const list = await overseer.listUploadDispositions();
      setRows(list);
      setError(null);
      for (const row of list) {
        if (row.disposition !== "quarantined" || announced.current.has(row.id)) continue;
        announced.current.add(row.id);
        const pattern = row.secretMatch ? ` (matched ${row.secretMatch.patternClass})` : "";
        toastsRef.current.add({
          title: "Upload quarantined — kept, not deleted",
          description: `${fileLabel(row)} is quarantined at ${row.location}${pattern}. ` +
            `Path: ${row.path}.`,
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
            aria-label={`Uploads: ${effective.total}, ${effective.quarantined} quarantined`}
            title="Uploads and what became of them"
            className="relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 text-kumo-subtle transition-colors duration-150 hover:bg-kumo-tint hover:text-kumo-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kumo-contrast active:scale-[0.96]"
          >
            <Archive size={16} aria-hidden="true" />
            <span className="text-[12px] leading-4 font-medium tabular-nums">{effective.total}</span>
            {effective.quarantined > 0 && (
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
        <Popover.Title>Uploads</Popover.Title>
        <Popover.Description>{summary}</Popover.Description>
        {error !== null && <p role="alert" className="mt-2 text-kumo-danger">{error}</p>}
        {rows === null && error === null && <p className="mt-2">Loading…</p>}
        {rows !== null && rows.length === 0 && (
          <p className="mt-2">No uploads yet.</p>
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
                  <dt>Classification</dt>
                  <dd className="break-words">{row.classification}</dd>
                  <dt>Disposition</dt>
                  <dd className="break-words">{row.disposition}</dd>
                  <dt>Location</dt>
                  <dd className="break-all">{row.location}</dd>
                  <dt>Path</dt>
                  <dd className="break-all">{row.path}</dd>
                </dl>
                {row.disposition === "quarantined" && (
                  <p className="mt-1 text-kumo-warning">
                    Quarantined
                    {row.secretMatch ? ` (matched ${row.secretMatch.patternClass})` : ""}: kept
                    at {row.location}; not deleted.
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
