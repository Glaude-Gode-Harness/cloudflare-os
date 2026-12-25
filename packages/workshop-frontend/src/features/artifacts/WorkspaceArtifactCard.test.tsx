// @vitest-environment jsdom
/* eslint-disable react/react-in-jsx-scope */

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { RpcStub } from "capnweb";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Overseer, WorkspaceArtifact } from "@gadgets/workshop-shared/api";
import { WorkspaceArtifactCard } from "./WorkspaceArtifactCard";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ARTIFACT_ID = "11111111-1111-4111-8111-111111111111";
const reference = `workspace://artifact/${ARTIFACT_ID}`;

const artifact: WorkspaceArtifact = {
  id: `artifact:${ARTIFACT_ID}`,
  chatId: 1,
  name: "notes.md",
  path: "notes.md",
  digest: "a".repeat(40),
  oid: "a".repeat(40),
  size: 14,
  mimeType: "text/markdown",
  uploadedAt: "2026-12-24T00:00:00.000Z",
  uploader: { type: "agent", id: "model-x", name: "Model X" },
  producer: { kind: "agent", id: "model-x", name: "Model X" },
  kind: "artifact",
  publishedAt: "2026-12-24T00:00:00.000Z",
  classification: "document",
  disposition: "kept",
  location: "d1:record",
};

let host: HTMLDivElement | undefined;
let root: Root | undefined;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  host?.remove();
  host = undefined;
});

const render = async (
  overrides: Partial<{ artifact: WorkspaceArtifact | undefined; onSendToAgent: (ref: string) => void }> = {},
) => {
  const resolveArtifact = vi.fn<(ref: string) => Promise<WorkspaceArtifact | undefined>>(
    async () => "artifact" in overrides ? overrides.artifact : artifact);
  const readArtifact = vi.fn<(ref: string) => Promise<{ artifact: WorkspaceArtifact; content: Uint8Array }>>(
    async () => ({
      artifact: "artifact" in overrides ? overrides.artifact! : artifact,
      content: new TextEncoder().encode("hello artifact\n"),
    }));
  const ov = { resolveArtifact, readArtifact } as unknown as RpcStub<Overseer>;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <WorkspaceArtifactCard
        overseer={ov}
        reference={reference}
        {...(overrides.onSendToAgent !== undefined
          ? { onSendToAgent: overrides.onSendToAgent } : {})}
      />,
    );
  });
  await act(async () => Promise.resolve());
  return { container: host, resolveArtifact, readArtifact };
};

const buttonByText = (container: HTMLElement, text: string): HTMLButtonElement | undefined =>
  [...container.querySelectorAll("button")].find(button => button.textContent === text);

describe("WorkspaceArtifactCard", () => {
  it("resolves the reference by id and shows producer, digest, disposition and location", async () => {
    const { container, resolveArtifact } = await render({
      onSendToAgent: vi.fn<(value: string) => void>(),
    });
    expect(resolveArtifact).toHaveBeenCalledWith(reference);
    expect(container.textContent).toContain("notes.md");
    expect(container.textContent).toContain("Model X");
    expect(container.textContent).toContain("a".repeat(40));
    expect(container.textContent).toContain("kept");
    expect(container.textContent).toContain("d1:record");
    expect(buttonByText(container, "Open")).toBeTruthy();
    expect(buttonByText(container, "Send to agent")).toBeTruthy();
    // No URL is fetched to resolve the artifact.
    expect(container.innerHTML).not.toContain("http");
  });

  it("Open reads the artifact by id and previews text content", async () => {
    const { container, readArtifact, resolveArtifact } = await render();
    await act(async () => buttonByText(container, "Open")!.click());
    await act(async () => Promise.resolve());
    expect(readArtifact).toHaveBeenCalledWith(reference);
    expect(container.textContent).toContain("hello artifact");
    // Still resolved, never re-fetched from a URL.
    expect(resolveArtifact).toHaveBeenCalledWith(reference);
  });

  it("Send to agent passes the workspace reference, not a URL", async () => {
    const onSendToAgent = vi.fn<(value: string) => void>();
    const { container } = await render({ onSendToAgent });
    await act(async () => buttonByText(container, "Send to agent")!.click());
    await act(async () => Promise.resolve());
    expect(onSendToAgent).toHaveBeenCalledWith(reference);
    expect(onSendToAgent.mock.calls[0][0].startsWith("workspace://artifact/")).toBe(true);
  });

  it("shows a clear state when the artifact no longer resolves", async () => {
    const { container } = await render({ artifact: undefined });
    expect(container.textContent).toContain("no longer in the workspace");
  });

  it("says a flagged artifact is still readable and not deleted", async () => {
    const flagged: WorkspaceArtifact = {
      ...artifact,
      disposition: "flagged",
      classification: "credential-match",
      secretMatch: { patternClass: "dotenv-secret-assignment" },
    };
    const { container } = await render({ artifact: flagged });
    expect(container.textContent).toContain("flagged");
    expect(container.textContent).toContain("Flagged (matched dotenv-secret-assignment)");
    expect(container.textContent).toContain("still readable");
    expect(container.textContent).toContain("not deleted");
    // No delete control: the card's only actions are Open and Send to agent.
    expect([...container.querySelectorAll("button")].map(button => button.textContent))
      .toEqual(expect.arrayContaining(["Open"]));
    expect(container.querySelectorAll("button")).toHaveLength(1);
  });

  it("says a quarantined artifact is read restricted", async () => {
    const quarantined: WorkspaceArtifact = {
      ...artifact,
      disposition: "quarantined",
      classification: "credential-match",
      secretMatch: { patternClass: "private-key" },
    };
    const { container } = await render({ artifact: quarantined });
    expect(container.textContent).toContain("quarantined");
    expect(container.textContent).toContain("read restricted");
  });
});
