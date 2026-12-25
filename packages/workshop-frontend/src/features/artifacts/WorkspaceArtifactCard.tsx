import { useEffect, useState } from "react";
import type { RpcStub } from "capnweb";
import type { Overseer, WorkspaceArtifact } from "@gadgets/workshop-shared/api";
import { parseWorkspaceArtifactReference } from "@gadgets/workshop-shared/workspace-artifacts";

/**
 * The artifact card for a `workspace://artifact/<id>` reference in a chat message: the consumer
 * resolves the id in the workspace (never by fetching a URL) and shows the producer, digest,
 * disposition and location, with Open (read the bytes by id) and Send to agent (put the reference
 * back in front of the agent).
 */
export type WorkspaceArtifactCardProps = {
  overseer: RpcStub<Overseer>;
  reference: string;
  onSendToAgent?: (reference: string) => void | Promise<void>;
};

const isTextLike = (artifact: WorkspaceArtifact): boolean =>
  artifact.mimeType.startsWith("text/") || artifact.mimeType === "application/json" ||
  artifact.mimeType === "application/x-ndjson";

const buttonClass =
  "cursor-pointer rounded-md border border-kumo-line px-2 py-1 text-[11px] font-medium " +
  "text-kumo-default transition-colors hover:bg-kumo-tint disabled:cursor-not-allowed disabled:opacity-40";

export const WorkspaceArtifactCard = ({
  overseer, reference, onSendToAgent,
}: WorkspaceArtifactCardProps) => {
  const [artifact, setArtifact] = useState<WorkspaceArtifact | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [sending, setSending] = useState(false);
  const id = parseWorkspaceArtifactReference(reference);

  useEffect(() => {
    if (id === undefined) {
      setError("Not a workspace artifact reference.");
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const row = await overseer.resolveArtifact(reference);
        if (cancelled) return;
        if (row === undefined) {
          setError("This artifact is no longer in the workspace.");
          return;
        }
        setArtifact(row);
      } catch (caught) {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : "Unable to resolve the artifact.");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [overseer, reference, id]);

  const openArtifact = async () => {
    setOpening(true);
    setError(null);
    try {
      const result = await overseer.readArtifact(reference);
      if (result === undefined) {
        setError("This artifact is no longer in the workspace.");
        return;
      }
      setArtifact(result.artifact);
      if (isTextLike(result.artifact) && result.content.byteLength <= 256 * 1024) {
        setPreview(new TextDecoder().decode(result.content));
        return;
      }
      if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
        const copy = new Uint8Array(result.content.byteLength);
        copy.set(result.content);
        const blob = new Blob([copy], { type: result.artifact.mimeType });
        const href = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = href;
        anchor.download = result.artifact.name ?? result.artifact.path.split("/").at(-1) ?? "artifact";
        anchor.click();
        URL.revokeObjectURL(href);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to open the artifact.");
    } finally {
      setOpening(false);
    }
  };

  const sendToAgent = async () => {
    if (onSendToAgent === undefined) return;
    setSending(true);
    setError(null);
    try {
      await onSendToAgent(reference);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to send the artifact.");
    } finally {
      setSending(false);
    }
  };

  if (artifact === null) {
    return (
      <div
        className="rounded-md border border-kumo-line p-2 text-[12px] leading-4 text-kumo-subtle"
        data-workspace-artifact={reference}
      >
        {error ?? "Resolving artifact…"}
      </div>
    );
  }

  return (
    <div
      className="rounded-md border border-kumo-line p-2 text-[12px] leading-4"
      data-workspace-artifact={artifact.id}
    >
      <div className="flex items-center gap-2">
        <span className="break-all font-medium text-kumo-default">
          {artifact.name ?? artifact.path}
        </span>
        <span className="ml-auto text-[11px] text-kumo-subtle">{artifact.producer.kind}</span>
      </div>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-kumo-subtle">
        <dt>Producer</dt>
        <dd className="break-all">{artifact.producer.name ?? artifact.producer.id}</dd>
        <dt>Digest</dt>
        <dd className="break-all font-mono">{artifact.digest}</dd>
        <dt>Disposition</dt>
        <dd>
          {artifact.disposition}
          {artifact.classification === "credential-match" ? " (credential-match)" : ""}
        </dd>
        <dt>Location</dt>
        <dd className="break-all">{artifact.location}</dd>
      </dl>
      {artifact.disposition === "flagged" && (
        <p className="mt-1 text-kumo-warning">
          Flagged
          {artifact.secretMatch ? ` (matched ${artifact.secretMatch.patternClass})` : ""}: kept and
          still readable; not deleted.
        </p>
      )}
      {artifact.disposition === "quarantined" && (
        <p className="mt-1 text-kumo-danger">
          Quarantined
          {artifact.secretMatch ? ` (matched ${artifact.secretMatch.patternClass})` : ""}: moved,
          read restricted.
        </p>
      )}
      {preview !== null && (
        <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-words text-[11px]">
          {preview}
        </pre>
      )}
      {error !== null && (
        <p role="alert" className="mt-1 text-kumo-danger">{error}</p>
      )}
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className={buttonClass}
          disabled={opening}
          onClick={() => void openArtifact()}
        >
          Open
        </button>
        {onSendToAgent !== undefined && (
          <button
            type="button"
            className={buttonClass}
            disabled={sending}
            onClick={() => void sendToAgent()}
          >
            Send to agent
          </button>
        )}
      </div>
    </div>
  );
};
