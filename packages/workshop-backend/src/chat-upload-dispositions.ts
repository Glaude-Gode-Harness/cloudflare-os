// The upload disclosure's rulebook (spec: User-Upload-Disclosure-Disposition.md, v0.1): what an
// upload is (classification), where it is, and what became of it. Pure functions over
// ChatUploadDisposition records; the Overseer writes the rows, in its durable storage, and the
// workspace's bin reads them.
//
// Secrets discipline: a finding names the pattern class, never the matched value. The scanner only
// ever returns the class; no matched text leaves it, is logged, or is stored.

import type {
  AiChatAuthorInfo,
  ChatUploadDisposition,
  UploadClassification,
  UploadDispositionCounts,
  UploadLocation,
  UploadSecretPatternClass,
} from "@gadgets/workshop-shared/api";

/** The upload's bytes are in the workspace's durable record store (the Overseer DO's SQLite). */
export const UPLOAD_LOCATION: UploadLocation = "d1:record";

/** Storage key prefix of a disposition row: `upload:<upload id>`. */
export const UPLOAD_DISPOSITION_KEY_PREFIX = "upload:";

export function uploadDispositionKey(uploadId: string): string {
  return `${UPLOAD_DISPOSITION_KEY_PREFIX}${uploadId}`;
}

/** The upload id a row's key names, or the key itself when it is not one of ours. */
export function uploadDispositionUploadId(key: string): string {
  return key.startsWith(UPLOAD_DISPOSITION_KEY_PREFIX)
    ? key.slice(UPLOAD_DISPOSITION_KEY_PREFIX.length) : key;
}

/** Sanitize an uploaded display name the same way an attachment name is sanitized. */
export function sanitizeUploadName(name: string | undefined): string | undefined {
  if (!name) return undefined;
  const result = name.replace(/[\r\n]/g, " ").slice(0, 255).trim();
  return result || undefined;
}

/** Normalize a declared MIME type; unsafe or absent values become application/octet-stream. */
export function sanitizeUploadMimeType(mimeType: string | undefined): string {
  if (!mimeType || /[\r\n]/.test(mimeType)) return "application/octet-stream";
  return mimeType.split(";", 1)[0].trim().toLowerCase() || "application/octet-stream";
}

// =======================================================================================
// Secrets patterns

/**
 * The patterns an upload is checked against, in the order a match is reported. The first match's
 * class is recorded; its text is never kept.
 */
const SECRET_PATTERNS: readonly (readonly [UploadSecretPatternClass, RegExp])[] = [
  ["private-key", /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/],
  ["aws-access-key-id", /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/],
  ["github-token", /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{20,})\b/],
  ["openai-anthropic-key", /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}\b/],
  ["stripe-key", /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/],
  ["google-api-key", /\bAIza[0-9A-Za-z_-]{35}\b/],
  ["slack-token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/],
  ["jwt", /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ["dotenv-secret-assignment",
    /(?:^|[\r\n])[ \t]*(?:export[ \t]+)?[A-Za-z_][A-Za-z0-9_]*(?:KEY|SECRET|TOKEN|PASSWORD|PASSWD|CREDENTIAL|AUTH)[A-Za-z0-9_]*[ \t]*[=:][ \t]*["']?[^\s"'#]{8,}/i],
];

// Enough overlap that a match split across two stream chunks is still seen. The longest pattern
// (a JWT or an assignment) can exceed a chunk; the tail is carried forward between chunks.
const SECRET_SCAN_OVERLAP_CHARS = 4096;

/**
 * Runs the secrets patterns over a text stream in bounded memory. It keeps only a short tail and
 * the class of the first match, never the matched text.
 */
export class UploadSecretScanner {
  #tail = "";
  #patternClass: UploadSecretPatternClass | undefined;

  /** Feed the next decoded chunk. */
  write(text: string): void {
    if (this.#patternClass !== undefined || text.length === 0) return;
    const window = this.#tail + text;
    for (const [patternClass, pattern] of SECRET_PATTERNS) {
      if (pattern.test(window)) {
        this.#patternClass = patternClass;
        break;
      }
    }
    this.#tail = window.slice(-SECRET_SCAN_OVERLAP_CHARS);
  }

  /** The class of the first pattern matched, if any. */
  get patternClass(): UploadSecretPatternClass | undefined {
    return this.#patternClass;
  }
}

/** Scan one decoded text for a secrets pattern; returns the class, never the value. */
export function scanUploadText(text: string): UploadSecretPatternClass | undefined {
  const scanner = new UploadSecretScanner();
  scanner.write(text);
  return scanner.patternClass;
}

// =======================================================================================
// Classification

const CONFIG_FILENAME =
  /^(?:\.env(?:\.[^/]*)?|\.npmrc|\.yarnrc(?:\.yml)?|\.pypirc|\.netrc|\.gitconfig|\.git-credentials|dockerfile|docker-compose\.ya?ml|.*\.(?:ini|cfg|conf|config|properties|toml|ya?ml|json|env))$/i;
const ARCHIVE_FILENAME = /\.(?:zip|tar|gz|tgz|bz2|xz|7z|rar|zst)$/i;
const IMAGE_FILENAME = /\.(?:png|jpe?g|gif|webp|bmp|svg|ico|tiff?|avif|heic)$/i;
const DOCUMENT_FILENAME = /\.(?:pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|md|markdown|csv|tsv|html?|epub)$/i;

const ARCHIVE_MIME_TYPES = new Set([
  "application/zip", "application/x-zip-compressed", "application/gzip", "application/x-gzip",
  "application/x-tar", "application/x-7z-compressed", "application/x-rar-compressed",
  "application/vnd.rar", "application/x-bzip2", "application/x-xz", "application/zstd",
]);
const CONFIG_MIME_TYPES = new Set([
  "application/json", "application/toml", "application/x-yaml", "text/yaml", "text/x-yaml",
  "application/x-ini", "text/x-ini", "text/x-toml",
  "application/x-ndjson", "application/x-properties", "text/x-properties",
]);
const DOCUMENT_MIME_TYPES = new Set([
  "application/pdf", "application/msword", "application/rtf",
  "application/vnd.ms-excel", "application/vnd.ms-powerpoint",
  "application/vnd.oasis.opendocument.text", "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation", "application/epub+zip",
]);

/**
 * What an upload is: `credential-match` when a secrets pattern matched (whatever its type),
 * otherwise by its filename and declared MIME type. `image` and `archive` are the binary
 * containers whose content is not scanned for secrets; every other class is text-scanned.
 */
export function classifyUpload(
  input: { name?: string; mimeType?: string },
  secretPatternClass?: UploadSecretPatternClass,
): UploadClassification {
  if (secretPatternClass !== undefined) return "credential-match";
  const name = sanitizeUploadName(input.name) ?? "";
  const base = name.replaceAll("\\", "/").split("/").at(-1) ?? "";
  const mimeType = sanitizeUploadMimeType(input.mimeType);
  if (CONFIG_FILENAME.test(base) || CONFIG_MIME_TYPES.has(mimeType)) return "config";
  if (ARCHIVE_FILENAME.test(base) || ARCHIVE_MIME_TYPES.has(mimeType)) return "archive";
  if (mimeType.startsWith("image/") || IMAGE_FILENAME.test(base)) return "image";
  if (DOCUMENT_FILENAME.test(base) || DOCUMENT_MIME_TYPES.has(mimeType) ||
      mimeType.startsWith("text/")) return "document";
  return "unknown";
}

/** Whether an upload of this class is scanned for secrets patterns (binary containers are not). */
export function uploadShouldScanForSecrets(classification: UploadClassification): boolean {
  return classification !== "image" && classification !== "archive";
}

// =======================================================================================
// Rows

/**
 * The row written when an upload's bytes land (Overseer.uploadBlob). A secrets match is recorded
 * at once: classification `credential-match`, disposition `flagged` (identified, still readable,
 * owner notified of its location), with the pattern class and the location, never the value.
 * Otherwise the row is `pending` until the file is attached.
 */
export function buildUploadIngestRecord(input: {
  uploadId: string;
  name?: string;
  mimeType?: string;
  oid: string;
  size: number;
  uploader: AiChatAuthorInfo;
  secretPatternClass?: UploadSecretPatternClass;
  now?: Date;
  uploadedAt?: string;
}): ChatUploadDisposition {
  const name = sanitizeUploadName(input.name);
  const mimeType = sanitizeUploadMimeType(input.mimeType);
  const classification = classifyUpload({ name, mimeType }, input.secretPatternClass);
  const now = (input.now ?? new Date()).toISOString();
  const uploadedAt = input.uploadedAt ?? now;
  const path = name ?? `upload-${input.uploadId}`;
  return {
    id: uploadDispositionKey(input.uploadId),
    ...(name !== undefined ? { name } : {}),
    path,
    digest: input.oid,
    oid: input.oid,
    size: input.size,
    mimeType,
    uploadedAt,
    uploader: input.uploader,
    classification,
    disposition: input.secretPatternClass !== undefined ? "flagged" : "pending",
    ...(input.secretPatternClass !== undefined ? {
      disposedAt: now,
      disposedBy: input.uploader,
      reason: flagReason(input.secretPatternClass),
      secretMatch: { patternClass: input.secretPatternClass },
    } : {}),
    location: UPLOAD_LOCATION,
  };
}

/**
 * The same row, updated when the upload is attached to a chat message (the disposition event):
 * `kept`, or `flagged` when the content matched a secrets pattern. A file already flagged stays
 * flagged; a file already quarantined (moved, read restricted) stays quarantined. The row is found
 * by its upload id (adopted for a handle without one), so this is an in-place update, not a
 * second row.
 */
export function buildUploadAttachedRecord(input: {
  existing?: ChatUploadDisposition;
  uploadId: string;
  chatId: number;
  name?: string;
  path?: string;
  mimeType?: string;
  oid?: string;
  digest: string;
  size: number;
  uploader: AiChatAuthorInfo;
  secretPatternClass?: UploadSecretPatternClass;
  now?: Date;
}): ChatUploadDisposition {
  const existing = input.existing;
  const name = sanitizeUploadName(input.name) ?? existing?.name;
  const mimeType = sanitizeUploadMimeType(input.mimeType ?? existing?.mimeType);
  const secretPatternClass = input.secretPatternClass ?? existing?.secretMatch?.patternClass;
  const classification = classifyUpload({ name, mimeType }, secretPatternClass);
  const now = (input.now ?? new Date()).toISOString();
  const flagged = secretPatternClass !== undefined;
  const quarantined = existing?.disposition === "quarantined";
  const oid = input.oid ?? existing?.oid;
  return {
    id: uploadDispositionKey(input.uploadId),
    chatId: input.chatId,
    ...(name !== undefined ? { name } : {}),
    path: input.path ?? existing?.path ?? name ?? `upload-${input.uploadId}`,
    digest: input.digest,
    ...(oid !== undefined ? { oid } : {}),
    size: input.size,
    mimeType,
    uploadedAt: existing?.uploadedAt ?? now,
    uploader: existing?.uploader ?? input.uploader,
    classification,
    disposition: quarantined ? "quarantined" : flagged ? "flagged" : "kept",
    disposedAt: now,
    disposedBy: input.uploader,
    reason: flagged ? (existing?.reason ?? flagReason(secretPatternClass)) : undefined,
    ...(flagged ? { secretMatch: { patternClass: secretPatternClass } } : {}),
    location: existing?.location ?? UPLOAD_LOCATION,
  };
}

/** The disposition when a chat that carries uploads is deleted. The row is kept, as a receipt. */
export function buildUploadDeletedRecord(
  existing: ChatUploadDisposition,
  disposedBy: AiChatAuthorInfo,
  now: Date = new Date(),
): ChatUploadDisposition {
  return {
    ...existing,
    disposition: "deleted",
    disposedAt: now.toISOString(),
    disposedBy,
    reason: "Chat deleted; the chat's message and worktree attachment were removed.",
  };
}

function flagReason(patternClass: UploadSecretPatternClass): string {
  return `Matched secrets pattern class ${patternClass}; the upload was flagged, kept and still ` +
    `readable, not deleted.`;
}

// =======================================================================================
// Counts and the invariant

/**
 * Count the rows by disposition and assert the invariant `kept + flagged + quarantined + deleted
 * + pending == total uploads`. Every row has exactly one disposition; an unknown stored value, or
 * a count that somehow fails to add up, throws rather than reporting a number that hides a file.
 */
export function countUploadDispositions(
  records: Iterable<ChatUploadDisposition>,
): UploadDispositionCounts {
  const counts: UploadDispositionCounts = {
    pending: 0, kept: 0, flagged: 0, quarantined: 0, deleted: 0, total: 0,
  };
  for (const record of records) {
    counts.total++;
    switch (record.disposition) {
      case "pending": counts.pending++; break;
      case "kept": counts.kept++; break;
      case "flagged": counts.flagged++; break;
      case "quarantined": counts.quarantined++; break;
      case "deleted": counts.deleted++; break;
      default:
        throw new Error(
          `Upload disposition row ${record.id} has an unknown disposition: ` +
          `${String((record as { disposition: unknown }).disposition)}.`);
    }
  }
  const accounted = counts.pending + counts.kept + counts.flagged + counts.quarantined +
    counts.deleted;
  if (accounted !== counts.total) {
    throw new Error(
      `Upload disposition invariant failed: ${accounted} accounted for out of ${counts.total}.`);
  }
  return counts;
}

/**
 * The one-line summary: "3 files kept, 1 flagged, 0 deleted" (plus ", N quarantined" when any are
 * quarantined, and ", N pending" when any are pending). `flagged` means identified, still
 * readable, owner notified; `quarantined` means moved, read restricted.
 */
export function uploadDispositionSummary(counts: UploadDispositionCounts): string {
  const quarantined = counts.quarantined > 0 ? `, ${counts.quarantined} quarantined` : "";
  const line = `${counts.kept} files kept, ${counts.flagged} flagged${quarantined}, ` +
    `${counts.deleted} deleted`;
  return counts.pending > 0 ? `${line}, ${counts.pending} pending` : line;
}
