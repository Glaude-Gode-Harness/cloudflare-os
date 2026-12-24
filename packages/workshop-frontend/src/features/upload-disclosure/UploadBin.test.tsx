// @vitest-environment jsdom
/* eslint-disable react/react-in-jsx-scope */

import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RpcStub } from "capnweb";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  AiChatAuthorInfo,
  ChatUploadDisposition,
  Overseer,
  UploadDispositionCounts,
} from "@gadgets/workshop-shared/api";

const mocks = vi.hoisted(() => ({ addToast: vi.fn<(toast: unknown) => void>() }));

vi.mock("@cloudflare/kumo", () => {
  // The popover's content is in the DOM whether or not the real one is open, so the list can be
  // asserted without a layout engine; the trigger renders its button as given.
  const Popover = Object.assign(
    ({ children }: { children?: ReactNode }) => <>{children}</>,
    {
      Trigger: ({ render }: { render: ReactNode }) => render,
      Content: ({ children }: { children?: ReactNode }) => <section>{children}</section>,
      Title: ({ children }: { children?: ReactNode }) => <h2>{children}</h2>,
      Description: ({ children }: { children?: ReactNode }) => <p>{children}</p>,
    },
  );
  return { Popover, useKumoToastManager: () => ({ add: mocks.addToast }) };
});

import { UploadBin } from "./UploadBin";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OWNER: AiChatAuthorInfo = { type: "user", id: "owner@example.com", name: "Owner" };
const baseRow = {
  digest: "a".repeat(40),
  size: 12,
  mimeType: "text/plain",
  uploadedAt: "2026-12-24T00:00:00.000Z",
  uploader: OWNER,
  disposedAt: "2026-12-24T00:00:01.000Z",
  disposedBy: OWNER,
  location: "d1:record" as const,
};

const keptRow: ChatUploadDisposition = {
  ...baseRow,
  id: "upload:11111111-1111-4111-8111-111111111111",
  chatId: 1,
  name: "notes.txt",
  path: "notes.txt",
  classification: "document",
  disposition: "kept",
};

const flaggedRow: ChatUploadDisposition = {
  ...baseRow,
  id: "upload:22222222-2222-4222-8222-222222222222",
  chatId: 1,
  name: ".env.local",
  path: ".env.local",
  digest: "b".repeat(40),
  classification: "credential-match",
  disposition: "flagged",
  secretMatch: { patternClass: "dotenv-secret-assignment" },
  reason: "Matched secrets pattern class dotenv-secret-assignment; the upload was flagged, kept " +
    "and still readable, not deleted.",
};

const quarantinedRow: ChatUploadDisposition = {
  ...baseRow,
  id: "upload:44444444-4444-4444-8444-444444444444",
  chatId: 1,
  name: ".env.production",
  path: ".env.production",
  digest: "c".repeat(40),
  classification: "credential-match",
  disposition: "quarantined",
  secretMatch: { patternClass: "private-key" },
  reason: "Moved and read restricted.",
};

const countsOf = (rows: ChatUploadDisposition[]): UploadDispositionCounts => {
  const counts: UploadDispositionCounts = {
    pending: 0, kept: 0, flagged: 0, quarantined: 0, deleted: 0, total: 0,
  };
  for (const row of rows) {
    counts.total++;
    counts[row.disposition]++;
  }
  return counts;
};

let host: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
  mocks.addToast.mockReset();
});

const render = async (rows: ChatUploadDisposition[], counts = countsOf(rows)) => {
  const listUploadDispositions = vi.fn<Overseer["listUploadDispositions"]>(async () => rows);
  const overseer = { listUploadDispositions } as unknown as RpcStub<Overseer>;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => {
    root!.render(<UploadBin overseer={overseer} counts={counts} />);
  });
  // Let the list's promise settle.
  await act(async () => Promise.resolve());
  return { listUploadDispositions, overseer, host, container: host };
};

const buttonText = (container: HTMLElement) =>
  [...container.querySelectorAll("button")].map((button) => button.getAttribute("aria-label") ?? button.textContent ?? "");

describe("UploadBin", () => {
  it("shows a live count and lists file, classification, disposition and location on click", async () => {
    const { container, listUploadDispositions } = await render([keptRow, flaggedRow, quarantinedRow]);
    expect(listUploadDispositions).toHaveBeenCalled();
    // Flagged and quarantined are different states and both are counted.
    expect(buttonText(container)).toEqual(["Uploads: 3, 1 flagged, 1 quarantined"]);
    expect(container.textContent).toContain("3");

    // The summary line and the one-click list's rows.
    expect(container.textContent).toContain("1 files kept, 1 flagged, 1 quarantined, 0 deleted");
    expect(container.textContent).toContain("notes.txt");
    expect(container.textContent).toContain("document");
    expect(container.textContent).toContain("kept");
    expect(container.textContent).toContain("d1:record");
    expect(container.textContent).toContain(".env.local");
    expect(container.textContent).toContain("credential-match");
    expect(container.textContent).toContain("flagged");
    expect(container.textContent).toContain(".env.production");
    expect(container.textContent).toContain("quarantined");
    // Flagged is still readable; quarantined is read restricted.
    expect(container.textContent).toContain("still readable");
    expect(container.textContent).toContain("read restricted");
  });

  it("offers no delete option, and tells the owner where a flagged file is", async () => {
    const { container } = await render([flaggedRow]);
    // Only the bin's own trigger is a button: there is no delete control in the option set.
    const buttons = [...container.querySelectorAll("button")];
    expect(buttons).toHaveLength(1);
    expect(buttons[0].getAttribute("aria-label")).toBe("Uploads: 1, 1 flagged, 0 quarantined");
    expect(container.textContent).not.toMatch(/delete immediately/i);
    // The flag notice names the location and the pattern class, and says it was not deleted.
    expect(container.textContent).toContain("kept at d1:record");
    expect(container.textContent).toContain("dotenv-secret-assignment");
    expect(container.textContent).toContain("still readable");
    expect(container.textContent).toContain("not deleted");
    // The owner is notified of the location, not the value.
    expect(mocks.addToast).toHaveBeenCalledTimes(1);
    const toast = mocks.addToast.mock.calls[0][0] as { title: string; description: string };
    expect(toast.title).toBe("Upload flagged — kept, not deleted");
    expect(toast.description).toContain(".env.local");
    expect(toast.description).toContain("d1:record");
    expect(toast.description).toContain("dotenv-secret-assignment");
    expect(toast.description).toContain("still readable");
  });

  it("omits the quarantined count from the summary when none are quarantined", async () => {
    const { container } = await render([keptRow, flaggedRow]);
    expect(buttonText(container)).toEqual(["Uploads: 2, 1 flagged, 0 quarantined"]);
    expect(container.textContent).toContain("1 files kept, 1 flagged, 0 deleted");
    expect(container.textContent).not.toContain("0 quarantined");
  });

  it("updates its count and list when the workspace's upload counts change", async () => {
    const { container, overseer } = await render([keptRow]);
    expect(buttonText(container)).toEqual(["Uploads: 1, 0 flagged, 0 quarantined"]);

    const deletedRow: ChatUploadDisposition = {
      ...flaggedRow,
      id: "upload:33333333-3333-4333-8333-333333333333",
      name: "old.txt",
      path: "old.txt",
      classification: "document",
      disposition: "deleted",
      secretMatch: undefined,
      reason: "Chat deleted.",
    };
    (overseer.listUploadDispositions as ReturnType<typeof vi.fn>).mockResolvedValue([
      keptRow, deletedRow,
    ]);
    await act(async () => {
      root!.render(
        <UploadBin
          overseer={overseer}
          counts={{ pending: 0, kept: 1, flagged: 0, quarantined: 0, deleted: 1, total: 2 }}
        />,
      );
    });
    await act(async () => Promise.resolve());
    expect(buttonText(container)).toEqual(["Uploads: 2, 0 flagged, 0 quarantined"]);
    expect(container.textContent).toContain("1 files kept, 0 flagged, 1 deleted");
    expect(container.textContent).toContain("old.txt");
  });
});
