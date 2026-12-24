// The workspace artifact ledger: one row per uploaded file or produced artifact, keyed in the
// workspace storage, plus the artifact reference (`workspace://artifact/<id>`) a chat message
// names and the near-term clone-URL floor (a GitHub or Cloudflare Artifacts Git URL cloned
// server-side with a credential REFERENCE, never the URL's userinfo token).
//
// Secrets discipline: a credential is resolved from an allowlisted reference name server-side and
// only ever sent in an Authorization header. A URL carrying userinfo is refused without echoing
// it; stored source URLs are sanitized (no userinfo, query or fragment). A secrets match records
// the pattern class, never the value.

import type {
  AiChatAuthorInfo, ChatUploadDisposition, CloneArtifactUrlInput, PublishedWorkspaceArtifact,
  UploadClassification, UploadDispositionCounts, UploadSecretPatternClass, WorkspaceArtifact,
  WorkspaceArtifactProducer, WorkspaceArtifactSource,
} from "@gadgets/workshop-shared/api";
import {
  isWorkspaceArtifactId, parseWorkspaceArtifactReference, workspaceArtifactReference,
} from "@gadgets/workshop-shared/workspace-artifacts";
import {
  classifyUpload, countUploadDispositions, sanitizeUploadMimeType, sanitizeUploadName,
  scanUploadText, UPLOAD_LOCATION, uploadShouldScanForSecrets,
} from "./chat-upload-dispositions";

/** Row-key prefix of a published artifact: `artifact:<artifact id>`. */
export const ARTIFACT_ROW_PREFIX = "artifact:";
/** Row-key prefix of an uploaded file: `upload:<upload id>`. */
export const UPLOAD_ROW_PREFIX = "upload:";

export function artifactRowKey(artifactId: string): string {
  return `${ARTIFACT_ROW_PREFIX}${artifactId}`;
}

/** The artifact reference id of a row: `artifact:<id>` names `<id>`, `upload:<id>` names `<id>`. */
export function artifactIdOfRow(row: Pick<ChatUploadDisposition, "id">): string {
  if (row.id.startsWith(ARTIFACT_ROW_PREFIX)) return row.id.slice(ARTIFACT_ROW_PREFIX.length);
  if (row.id.startsWith(UPLOAD_ROW_PREFIX)) return row.id.slice(UPLOAD_ROW_PREFIX.length);
  return row.id;
}

/** The canonical `workspace://artifact/<id>` reference for a ledger row. */
export function artifactReferenceOfRow(row: Pick<ChatUploadDisposition, "id">): string {
  const id = artifactIdOfRow(row);
  return isWorkspaceArtifactId(id) ? workspaceArtifactReference(id) : row.id;
}

/** The producer view of a chat author: a user stays a user; an agent or gadget is an agent. */
export function producerFromAuthor(author: AiChatAuthorInfo): WorkspaceArtifactProducer {
  return {
    kind: author.type === "user" ? "user" : "agent",
    id: author.id,
    name: author.name,
  };
}

/** Normalize any ledger row (upload or artifact) to the unified artifact shape. */
export function toWorkspaceArtifact(row: ChatUploadDisposition): WorkspaceArtifact {
  const kind = row.id.startsWith(ARTIFACT_ROW_PREFIX) ? "artifact" : "upload";
  const artifact = row as WorkspaceArtifact;
  return {
    ...row,
    kind,
    producer: artifact.producer ?? producerFromAuthor(row.uploader),
    publishedAt: artifact.publishedAt ?? row.uploadedAt,
  };
}

/** Counts over a set of unified rows, asserting the same invariant as uploads. */
export function countWorkspaceArtifacts(
  rows: Iterable<ChatUploadDisposition>,
): UploadDispositionCounts {
  return countUploadDispositions(rows);
}

/**
 * Resolve one row in the unified ledger by a `workspace://artifact/<id>` reference, a bare id, or
 * a row key (`artifact:<id>` / `upload:<id>`). An artifact row wins over an upload of the same id.
 */
export function findArtifactRow(
  rows: Iterable<ChatUploadDisposition>, idOrReference: string,
): ChatUploadDisposition | undefined {
  const raw = idOrReference.trim();
  if (raw === "") return undefined;
  const list = [...rows];
  let id: string | undefined;
  if (raw.startsWith("workspace://")) {
    id = parseWorkspaceArtifactReference(raw);
    if (id === undefined) return undefined;
  } else if (raw.startsWith(ARTIFACT_ROW_PREFIX) || raw.startsWith(UPLOAD_ROW_PREFIX)) {
    return list.find(row => row.id === raw);
  } else {
    if (!isWorkspaceArtifactId(raw)) return undefined;
    id = raw;
  }
  let upload: ChatUploadDisposition | undefined;
  for (const row of list) {
    if (row.id === artifactRowKey(id)) return row;
    if (row.id === `${UPLOAD_ROW_PREFIX}${id}`) upload = row;
  }
  return upload;
}

// =======================================================================================
// Published artifact rows

/**
 * The row written when a producer publishes bytes (or a clone result) into the workspace
 * storage. The bytes are an immutable Git blob (`oid`); the row records the producer, the path,
 * the digest, the classification, the location and the disposition. A secrets match is recorded
 * at once as `credential-match` / `flagged` (identified, still readable, owner notified of its
 * location) with the pattern class, never the value; the artifact is kept, not deleted.
 */
export function buildArtifactRecord(input: {
  artifactId: string;
  path: string;
  name?: string;
  mimeType?: string;
  oid: string;
  size: number;
  producer: WorkspaceArtifactProducer;
  author: AiChatAuthorInfo;
  source?: WorkspaceArtifactSource;
  chatId?: number;
  secretPatternClass?: UploadSecretPatternClass;
  now?: Date;
  publishedAt?: string;
}): WorkspaceArtifact {
  const name = sanitizeUploadName(input.name);
  const mimeType = sanitizeUploadMimeType(input.mimeType);
  const path = sanitizeUploadName(input.path) ?? name ?? `artifact-${input.artifactId}`;
  const patternClass = input.secretPatternClass;
  const classification: UploadClassification =
    classifyUpload({ name: name ?? path, mimeType }, patternClass);
  const now = (input.now ?? new Date()).toISOString();
  const publishedAt = input.publishedAt ?? now;
  return {
    id: artifactRowKey(input.artifactId),
    ...(input.chatId !== undefined ? { chatId: input.chatId } : {}),
    ...(name !== undefined ? { name } : {}),
    path,
    digest: input.oid,
    oid: input.oid,
    size: input.size,
    mimeType,
    uploadedAt: publishedAt,
    uploader: input.author,
    producer: input.producer,
    kind: "artifact",
    publishedAt,
    classification,
    disposition: patternClass !== undefined ? "flagged" : "kept",
    ...(patternClass !== undefined ? {
      disposedAt: now,
      disposedBy: input.author,
      reason: `Matched secrets pattern class ${patternClass}; the artifact was flagged, kept and ` +
        `still readable, not deleted.`,
      secretMatch: { patternClass },
    } : {}),
    ...(input.source !== undefined ? { source: input.source } : {}),
    location: UPLOAD_LOCATION,
  };
}

/** Scan published bytes for a secrets pattern class (text-like content only), never the value. */
export function scanArtifactForSecrets(
  input: { name?: string; path: string; mimeType?: string }, content: Uint8Array,
): UploadSecretPatternClass | undefined {
  const preliminary = classifyUpload({ name: input.name ?? input.path, mimeType: input.mimeType });
  if (!uploadShouldScanForSecrets(preliminary)) return undefined;
  if (content.includes(0)) return undefined;
  return scanUploadText(new TextDecoder("utf-8", { fatal: false, ignoreBOM: true }).decode(content));
}

/** The `PublishedWorkspaceArtifact` result: the row and the reference the producer puts in chat. */
export function publishedArtifact(row: ChatUploadDisposition): PublishedWorkspaceArtifact {
  const artifact = toWorkspaceArtifact(row);
  return { artifact, reference: artifactReferenceOfRow(artifact) };
}

// =======================================================================================
// Clone-URL recognition and the credential reference

/** A recognized clone target; `url` is always sanitized (https, no userinfo, no query/fragment). */
export type CloneUrlTarget =
  | {
    kind: "github";
    host: "github.com";
    owner: string;
    repo: string;
    url: string;
    ref?: string;
  }
  | {
    kind: "artifacts";
    host: string;
    namespace: string;
    repo: string;
    url: string;
    ref?: string;
  };

export type CloneUrlErrorCode =
  | "invalid_clone_url"
  | "credentials_in_url"
  | "unsupported_clone_host"
  | "credential_unavailable"
  | "unknown_credential_ref"
  | "clone_limit_exceeded"
  | "clone_failed";

/** A typed clone failure. Its message never carries a token or the raw URL. */
export class CloneUrlError extends Error {
  readonly code: CloneUrlErrorCode;
  constructor(code: CloneUrlErrorCode, message: string) {
    super(message);
    this.name = "CloneUrlError";
    this.code = code;
  }
}

const GITHUB_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const ARTIFACTS_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function githubTarget(owner: string, repoWithGit: string): CloneUrlTarget {
  const repo = repoWithGit.replace(/\.git$/i, "");
  if (!GITHUB_SEGMENT.test(owner) || !GITHUB_SEGMENT.test(repo)) {
    throw new CloneUrlError("invalid_clone_url", "Not a recognized GitHub repository.");
  }
  return { kind: "github", host: "github.com", owner, repo, url: `https://github.com/${owner}/${repo}` };
}

function artifactsTarget(host: string, namespace: string, repoWithGit: string): CloneUrlTarget {
  const repo = repoWithGit.replace(/\.git$/i, "");
  if (!ARTIFACTS_SEGMENT.test(namespace) || !ARTIFACTS_SEGMENT.test(repo)) {
    throw new CloneUrlError("invalid_clone_url", "Not a recognized Cloudflare Artifacts repository.");
  }
  return {
    kind: "artifacts", host,
    namespace, repo, url: `https://${host}/git/${namespace}/${repo}.git`,
  };
}

function isArtifactsHost(host: string): boolean {
  return host === "artifacts.cloudflare.net" || host.endsWith(".artifacts.cloudflare.net");
}

/**
 * Recognize a GitHub or Cloudflare Artifacts Git URL. GitHub: `https://github.com/<owner>/<repo>`
 * (with or without `.git`) and `git@github.com:<owner>/<repo>`; Artifacts:
 * `https://<account>.artifacts.cloudflare.net/git/<namespace>/<repo>.git`. A URL carrying a
 * username/password is refused with `credentials_in_url` and the input is never echoed. Any other
 * host is `unsupported_clone_host` (not a clone URL, not an error the caller should surface).
 */
export function parseCloneUrl(raw: string): CloneUrlTarget {
  const input = raw.trim();
  if (input === "") throw new CloneUrlError("invalid_clone_url", "Empty clone URL.");
  // scp-like GitHub SSH form: git@github.com:owner/repo(.git)
  const scp = /^git@([^:/\s]+):([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(input);
  if (scp) {
    const [, host, owner, repo] = scp;
    if (host.toLowerCase() !== "github.com") {
      throw new CloneUrlError("unsupported_clone_host", "Only GitHub and Cloudflare Artifacts clone URLs are supported.");
    }
    return githubTarget(owner, repo);
  }
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new CloneUrlError("invalid_clone_url", "Not a recognized clone URL.");
  }
  if (url.protocol === "ssh:") {
    // ssh://git@github.com/owner/repo.git
    if (url.username !== "git" || url.password !== "") {
      throw new CloneUrlError("credentials_in_url",
        "A clone URL must not carry credentials; use a credential reference.");
    }
    if (url.hostname.toLowerCase() !== "github.com") {
      throw new CloneUrlError("unsupported_clone_host", "Only GitHub and Cloudflare Artifacts clone URLs are supported.");
    }
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length !== 2) throw new CloneUrlError("invalid_clone_url", "Not a recognized GitHub repository.");
    return githubTarget(segments[0], segments[1]);
  }
  if (url.protocol !== "https:") {
    throw new CloneUrlError("unsupported_clone_host", "Only https:// clone URLs are supported.");
  }
  const host = url.hostname.toLowerCase();
  const isGitHub = host === "github.com" || host === "www.github.com";
  if (!isGitHub && !isArtifactsHost(host)) {
    throw new CloneUrlError("unsupported_clone_host", "Only GitHub and Cloudflare Artifacts clone URLs are supported.");
  }
  // Refuse a token in the URL; never use it. The input is not echoed.
  if (url.username !== "" || url.password !== "") {
    throw new CloneUrlError("credentials_in_url",
      "A clone URL must not carry credentials; use a credential reference.");
  }
  const segments = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  if (isGitHub) {
    if (segments.length !== 2) throw new CloneUrlError("invalid_clone_url", "Not a recognized GitHub repository.");
    return githubTarget(segments[0], segments[1]);
  }
  // Artifacts: /git/<namespace>/<repo>.git
  if (segments.length !== 3 || segments[0] !== "git") {
    throw new CloneUrlError("invalid_clone_url", "Not a recognized Cloudflare Artifacts repository.");
  }
  return artifactsTarget(host, segments[1], segments[2]);
}

/** Whether a text contains any URL that looks like a supported clone target (never parses tokens). */
export function looksLikeCloneUrl(url: string): boolean {
  try {
    parseCloneUrl(url);
    return true;
  } catch {
    return false;
  }
}

/** Allowlisted credential reference names and the env secret each resolves from. */
export const CLONE_CREDENTIAL_REFS: Record<string, { kind: "github" | "artifacts"; env: string }> = {
  "github-token": { kind: "github", env: "CLONE_GITHUB_TOKEN" },
  "artifacts-token": { kind: "artifacts", env: "CLONE_ARTIFACTS_TOKEN" },
};

/** The minimal env a clone credential can resolve from (a deployment secret binding). */
export type CloneCredentialEnv = Record<string, unknown>;

/**
 * Resolve the credential for a clone from its reference name. Only allowlisted names are
 * accepted; a raw token is not an input. Returns undefined when the deployment has not set the
 * referenced secret (public GitHub clones need none).
 */
export function resolveCloneCredential(
  credentialRef: string | undefined, kind: "github" | "artifacts",
  env: CloneCredentialEnv,
): { ref: string; token?: string } {
  const ref = credentialRef ?? (kind === "github" ? "github-token" : "artifacts-token");
  const spec = CLONE_CREDENTIAL_REFS[ref];
  if (!spec || spec.kind !== kind) {
    throw new CloneUrlError("unknown_credential_ref",
      "Unknown credential reference for this clone source.");
  }
  const value = env[spec.env];
  return { ref, ...(typeof value === "string" && value !== "" ? { token: value } : {}) };
}

// =======================================================================================
// Clone fetchers (GitHub tarball API; Cloudflare Artifacts content API -> tar)

/** The fetch shape the clone handler uses; tests inject a fake. */
export type CloneFetch = (
  input: string, init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<Response>;

/** The largest cloned archive a workspace accepts from the clone floor (matches the 100 MB store). */
export const MAX_CLONED_ARCHIVE_BYTES = 100 * 1024 * 1024;

export type ClonedRepository = {
  bytes: Uint8Array;
  mimeType: string;
  path: string;
  ref?: string;
  source: WorkspaceArtifactSource;
};

async function readBoundedBytes(response: Response, limit: number, label: string): Promise<Uint8Array> {
  const length = Number(response.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > limit) {
    throw new CloneUrlError("clone_limit_exceeded", `${label} exceeds the workspace artifact size limit.`);
  }
  const buffer = new Uint8Array(await response.arrayBuffer());
  if (buffer.byteLength > limit) {
    throw new CloneUrlError("clone_limit_exceeded", `${label} exceeds the workspace artifact size limit.`);
  }
  return buffer;
}

async function cloneGithub(
  target: Extract<CloneUrlTarget, { kind: "github" }>, ref: string | undefined,
  token: string | undefined, fetchImpl: CloneFetch,
): Promise<ClonedRepository> {
  const api = `https://api.github.com/repos/${encodeURIComponent(target.owner)}/` +
    `${encodeURIComponent(target.repo)}/tarball` + (ref ? `/${encodeURIComponent(ref)}` : "");
  const headers: Record<string, string> = {
    accept: "application/vnd.github+json",
    "user-agent": "gadgets-workshop-artifact-clone",
    "x-github-api-version": "2022-11-28",
  };
  if (token !== undefined) headers.authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetchImpl(api, { headers });
  } catch {
    throw new CloneUrlError("clone_failed", "The GitHub clone request failed.");
  }
  if (!response.ok) {
    throw new CloneUrlError("clone_failed",
      `GitHub refused the clone (HTTP ${response.status}). Check the repository and the credential reference.`);
  }
  const bytes = await readBoundedBytes(response, MAX_CLONED_ARCHIVE_BYTES, "The cloned repository");
  return {
    bytes, mimeType: "application/gzip", path: `${target.repo}.tar.gz`,
    ...(ref !== undefined ? { ref } : {}),
    source: { kind: "clone", host: "github.com", url: target.url, ...(ref !== undefined ? { ref } : {}) },
  };
}

async function artifactsJson<T>(
  fetchImpl: CloneFetch, url: string, token: string | undefined, label: string,
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (token !== undefined) headers.authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetchImpl(url, { headers });
  } catch {
    throw new CloneUrlError("clone_failed", `The Cloudflare Artifacts ${label} request failed.`);
  }
  if (!response.ok) {
    throw new CloneUrlError("clone_failed",
      `Cloudflare Artifacts refused the ${label} request (HTTP ${response.status}). Check the repository and the credential reference.`);
  }
  return await response.json() as T;
}

type ArtifactsRefs = {
  result?: {
    head?: { target?: string; hash?: string | null };
    refs?: { name: string; short_name: string; kind: string; hash: string }[];
  };
};
type ArtifactsTree = {
  result?: { tree_hash?: string; truncated?: boolean; incomplete?: boolean; entries?: {
    name: string; path: string; mode: string; hash: string; type: string; size?: number;
  }[] };
  result_info?: { cursor?: string };
};
type ArtifactsFile = Uint8Array;

function artifactsContentBase(target: Extract<CloneUrlTarget, { kind: "artifacts" }>): string {
  return `https://${target.host}/content/${encodeURIComponent(target.namespace)}/` +
    `${encodeURIComponent(target.repo)}`;
}

async function cloneArtifacts(
  target: Extract<CloneUrlTarget, { kind: "artifacts" }>, ref: string | undefined,
  token: string | undefined, fetchImpl: CloneFetch,
): Promise<ClonedRepository> {
  if (token === undefined) {
    throw new CloneUrlError("credential_unavailable",
      "Cloudflare Artifacts requires a credential reference; the deployment has no such secret configured.");
  }
  const base = artifactsContentBase(target);
  const refsEnvelope = await artifactsJson<ArtifactsRefs>(
    fetchImpl, `${base}/refs?prefix=refs/&limit=100`, token, "refs");
  const refs = refsEnvelope.result ?? {};
  const headHash = refs.head?.hash ?? undefined;
  let commit: string | undefined;
  if (ref !== undefined) {
    if (/^[0-9a-f]{40}$/i.test(ref)) {
      commit = ref;
    } else {
      const matches = (refs.refs ?? []).filter(candidate =>
        candidate.name === ref || candidate.short_name === ref ||
        candidate.name === `refs/heads/${ref}` || candidate.name === `refs/tags/${ref}`);
      commit = matches[0]?.hash;
    }
  } else {
    commit = headHash;
  }
  if (commit === undefined) {
    throw new CloneUrlError("clone_failed", "Cloudflare Artifacts has no such ref or the repository is empty.");
  }
  const entries: { path: string; type: string; size?: number }[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 1000; page++) {
    const url = `${base}/tree?ref=${encodeURIComponent(commit)}&recursive=true&limit=1000` +
      (cursor !== undefined ? `&cursor=${encodeURIComponent(cursor)}` : "");
    const tree = await artifactsJson<ArtifactsTree>(fetchImpl, url, token, "tree");
    const listing = tree.result;
    if (!listing) throw new CloneUrlError("clone_failed", "Cloudflare Artifacts returned no tree.");
    if (listing.incomplete === true) {
      throw new CloneUrlError("clone_failed", "The Cloudflare Artifacts tree is incomplete and cannot be cloned whole.");
    }
    for (const entry of listing.entries ?? []) {
      if (entry.type === "tree" || entry.type === "gitlink") continue;
      entries.push({ path: entry.path, type: entry.type, ...(entry.size !== undefined ? { size: entry.size } : {}) });
    }
    // A truncated tree is paged with its cursor until every entry is listed.
    const next = tree.result_info?.cursor;
    if (next === undefined || next === "" || next === cursor) {
      if (listing.truncated === true) {
        throw new CloneUrlError("clone_failed", "The Cloudflare Artifacts tree was truncated and cannot be cloned whole.");
      }
      break;
    }
    cursor = next;
  }
  const files: { path: string; content: Uint8Array; mode: number }[] = [];
  let total = 0;
  for (const entry of entries.toSorted((a, b) => a.path.localeCompare(b.path))) {
    const headers: Record<string, string> = { authorization: `Bearer ${token}` };
    let response: Response;
    try {
      response = await fetchImpl(
        `${base}/file?ref=${encodeURIComponent(commit)}&path=${encodeURIComponent(entry.path)}`,
        { headers });
    } catch {
      throw new CloneUrlError("clone_failed", "The Cloudflare Artifacts file request failed.");
    }
    if (!response.ok) {
      throw new CloneUrlError("clone_failed",
        `Cloudflare Artifacts refused a file request (HTTP ${response.status}).`);
    }
    const content: ArtifactsFile = new Uint8Array(await response.arrayBuffer());
    total += content.byteLength;
    if (total > MAX_CLONED_ARCHIVE_BYTES) {
      throw new CloneUrlError("clone_limit_exceeded", "The cloned repository exceeds the workspace artifact size limit.");
    }
    files.push({ path: entry.path, content, mode: entry.type === "exec" ? 0o755 : 0o644 });
  }
  const bytes = buildTarArchive(files);
  return {
    bytes, mimeType: "application/x-tar", path: `${target.repo}.tar`, ref: commit,
    source: { kind: "clone", host: target.host, url: target.url, ref: commit },
  };
}

/**
 * Clone a recognized source into bytes the workspace stores as one artifact. GitHub uses the
 * tarball API (no git binary; token in an Authorization header only, never the URL). Cloudflare
 * Artifacts reads its content API and packs the files into a tar archive.
 */
export async function cloneRepository(
  target: CloneUrlTarget, input: { ref?: string; token?: string; fetch?: CloneFetch } = {},
): Promise<ClonedRepository> {
  const fetchImpl = input.fetch ?? ((url, init) => fetch(url, init));
  return target.kind === "github"
    ? cloneGithub(target, input.ref, input.token, fetchImpl)
    : cloneArtifacts(target, input.ref, input.token, fetchImpl);
}

// =======================================================================================
// Minimal deterministic tar writer (ustar, GNU long names) for the Artifacts clone floor

function encode(value: number, length: number): Uint8Array {
  const digits = value.toString(8).padStart(length - 1, "0").slice(-(length - 1)) + "\0";
  return new TextEncoder().encode(digits);
}

function text(value: string, target: Uint8Array, offset: number, length: number): void {
  const bytes = new TextEncoder().encode(value);
  target.set(bytes.subarray(0, length), offset);
}

function tarHeader(input: {
  name: string; mode: number; size: number; typeflag: string; linkname?: string;
}): Uint8Array {
  const header = new Uint8Array(512);
  text(input.name, header, 0, 100);
  header.set(encode(input.mode, 8), 100);
  header.set(encode(0, 8), 108);
  header.set(encode(0, 8), 116);
  header.set(encode(input.size, 12), 124);
  header.set(encode(0, 12), 136);
  header.fill(0x20, 148, 156);
  header[156] = input.typeflag.charCodeAt(0);
  if (input.linkname !== undefined) text(input.linkname, header, 157, 100);
  text("ustar\0", header, 257, 6);
  text("00", header, 263, 2);
  let checksum = 0;
  for (const byte of header) checksum += byte;
  header.set(new TextEncoder().encode(checksum.toString(8).padStart(6, "0") + "\0 "), 148);
  return header;
}

function tarEntry(path: string, content: Uint8Array, mode: number): Uint8Array[] {
  const chunks: Uint8Array[] = [];
  const nameBytes = new TextEncoder().encode(path);
  if (nameBytes.byteLength > 100) {
    // GNU LongLink: a 'L' entry carrying the full path, then the header with a short name.
    const longName = new TextEncoder().encode(path + "\0");
    chunks.push(tarHeader({ name: "././@LongLink", mode: 0, size: longName.byteLength, typeflag: "L" }));
    const paddedLong = new Uint8Array(Math.ceil(longName.byteLength / 512) * 512);
    paddedLong.set(longName);
    chunks.push(paddedLong);
  }
  chunks.push(tarHeader({ name: path.slice(0, 100), mode, size: content.byteLength, typeflag: "0" }));
  if (content.byteLength > 0) {
    const padded = new Uint8Array(Math.ceil(content.byteLength / 512) * 512);
    padded.set(content);
    chunks.push(padded);
  }
  return chunks;
}

/** Build a deterministic tar archive (mtime 0, entries sorted by path). */
export function buildTarArchive(
  files: readonly { path: string; content: Uint8Array; mode?: number }[],
): Uint8Array {
  const chunks: Uint8Array[] = [];
  for (const file of [...files].toSorted((a, b) => a.path.localeCompare(b.path))) {
    const path = file.path.replaceAll("\\", "/").replace(/^\/+/, "");
    if (path === "" || path.split("/").some(segment => segment === ".." || segment === ".")) {
      throw new CloneUrlError("clone_failed", "The cloned repository has an unsafe path.");
    }
    chunks.push(...tarEntry(path, file.content, file.mode ?? 0o644));
  }
  chunks.push(new Uint8Array(1024));
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const archive = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    archive.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return archive;
}

// =======================================================================================
// The clone handler's single entry point for the Overseer

/**
 * Clone a URL into the bytes plus the artifact-row inputs. Refuses a URL with credentials;
 * resolves the token from the allowlisted credential reference; the caller writes the blob and
 * fills the row's `oid` with its digest.
 */
export async function cloneToArtifact(
  input: CloneArtifactUrlInput, producer: WorkspaceArtifactProducer, author: AiChatAuthorInfo,
  env: CloneCredentialEnv, fetchImpl: CloneFetch,
): Promise<{
  artifactId: string;
  clone: ClonedRepository;
  secretPatternClass?: UploadSecretPatternClass;
  producer: WorkspaceArtifactProducer;
  author: AiChatAuthorInfo;
}> {
  const target = parseCloneUrl(input.url);
  const credential = resolveCloneCredential(input.credentialRef, target.kind, env);
  const clone = await cloneRepository(target, {
    ...(input.ref !== undefined ? { ref: input.ref } : {}),
    ...(credential.token !== undefined ? { token: credential.token } : {}),
    fetch: fetchImpl,
  });
  const secretPatternClass = scanArtifactForSecrets(
    { path: clone.path, name: clone.path, mimeType: clone.mimeType }, clone.bytes);
  return {
    artifactId: crypto.randomUUID(), clone, producer, author,
    ...(secretPatternClass !== undefined ? { secretPatternClass } : {}),
  };
}
