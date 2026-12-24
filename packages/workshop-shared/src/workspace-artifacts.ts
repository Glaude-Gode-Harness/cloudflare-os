// The workspace artifact reference: how a chat message names an artifact in the workspace's
// storage without carrying a URL, a token or a clone. A reference is `workspace://artifact/<id>`;
// the consumer resolves the id in the workspace and reads the bytes there. Capability by
// reference, never by URL.

/** The scheme and authority every workspace artifact reference begins with. */
export const WORKSPACE_ARTIFACT_REFERENCE_PREFIX = "workspace://artifact/";

/** Letters, digits and the few separators an artifact id (or upload id) may use. */
const ARTIFACT_ID_PATTERN = "[A-Za-z0-9][A-Za-z0-9._:-]{0,127}";

/** Matches one reference and captures its id; `g` so a message can carry several. */
const REFERENCE_PATTERN = new RegExp(
  `workspace://artifact/(${ARTIFACT_ID_PATTERN})(?![A-Za-z0-9._:-])`, "g");

/** Whether `id` is a well-formed artifact reference id. */
export function isWorkspaceArtifactId(id: string): boolean {
  return new RegExp(`^${ARTIFACT_ID_PATTERN}$`).test(id);
}

/**
 * The canonical reference for an artifact id, e.g. `workspace://artifact/3f1c…`. Throws when the
 * id is empty or carries characters a reference cannot name.
 */
export function workspaceArtifactReference(id: string): string {
  if (!isWorkspaceArtifactId(id)) {
    throw new Error("A workspace artifact id must be 1–128 letters, digits, '.', '_', ':' or '-'.");
  }
  return `${WORKSPACE_ARTIFACT_REFERENCE_PREFIX}${id}`;
}

/**
 * The id a reference names, or undefined when `value` is not a well-formed workspace artifact
 * reference. Accepts only the exact `workspace://artifact/<id>` form (surrounding whitespace
 * allowed); a bare id or a URL is not a reference.
 */
export function parseWorkspaceArtifactReference(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed.startsWith(WORKSPACE_ARTIFACT_REFERENCE_PREFIX)) return undefined;
  const id = trimmed.slice(WORKSPACE_ARTIFACT_REFERENCE_PREFIX.length);
  return isWorkspaceArtifactId(id) ? id : undefined;
}

/**
 * Every distinct workspace artifact id a text references, in order of first appearance. A message
 * may carry several references; the consumer resolves each by id.
 */
export function findWorkspaceArtifactReferences(text: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const match of text.matchAll(REFERENCE_PATTERN)) {
    const id = match[1];
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

/**
 * Replace every workspace artifact reference in `text` with `replace(id)`. Used when a message is
 * rewritten (for example, a clone URL recognized at ingest becomes an artifact reference).
 */
export function rewriteWorkspaceArtifactReferences(
  text: string,
  replace: (id: string, reference: string) => string,
): string {
  return text.replace(REFERENCE_PATTERN, (reference, id: string) => replace(id, reference));
}
