# Workspace artifacts: capability by reference, never by URL (v0.1)

The gap (T-701, 2026-12-24): one agent could not clone a repository from its environment, so a
GitHub/Cloudflare Artifacts clone URL carrying a token was carried by the human through chat and a
workspace file. A URL with a token is a capability living in a transcript. This v0.1 makes the
artifact a shared object in the workspace storage and gives it a reference:

```
workspace://artifact/<id>          (the ledger row carries id + digest + producer)
```

A consumer resolves the id in the workspace; it never fetches a URL, runs a clone, or needs the
human to carry a token. A near-term floor recognizes a GitHub or Cloudflare Artifacts Git URL in a
chat message, clones it server-side with a credential **reference**, stores it as an artifact and
rewrites the message to the artifact reference. The URL's userinfo token is refused, never used and
never stored.

## One row for uploads and agent artifacts

The upload-disclosure ledger (`chat-upload-dispositions.ts`, T-700) is the base. The unified row is
`WorkspaceArtifact` in `packages/workshop-shared/src/api.ts`: `id`, `path`, `digest` (Git blob OID),
`size`, `mimeType`, `producer` (`user` or `agent`), `kind` (`upload` or `artifact`),
`classification`, `disposition`, `location`, `source` (sanitized clone source when cloned), and the
T-700 fields (`uploader`, `uploadedAt`, `disposedAt/By`, `reason`, `secretMatch`, `chatId`).

- User uploads keep their `upload:<uploadId>` rows in `uploadDispositions` (unchanged; the T-700
  upload disclosure, bin and invariant are intact).
- Agent artifacts are `artifact:<artifactId>` rows in `workspaceArtifacts` (`overseer-storage.ts`,
  storage version 13 -> 14, `migrateToWorkspaceArtifacts`).
- `listWorkspaceArtifacts()` reads one ledger from both; `resolveArtifact(refOrId)` finds either
  (an `artifact:` row wins over an `upload:` row of the same id); the invariant
  `kept + quarantined + deleted + pending == total` is asserted over the unified rows
  (`countWorkspaceArtifacts`).
- A published text-like artifact is scanned with the T-700 secrets patterns; a match is recorded as
  `credential-match` / `quarantined` with the pattern class only, and the artifact is **kept**, not
  deleted. Binary classes (image, archive) are not scanned, as in T-700.

## API (Overseer, `packages/workshop-backend/src/overseer.ts`)

Producer side:

- `publishArtifact({ path, name?, mimeType?, content })` writes the bytes as an immutable Git blob,
  writes the ledger row with the authenticated client as producer, and returns
  `{ artifact, reference }`.
- `cloneArtifactFromUrl({ url, credentialRef?, ref?, chatId? })` recognizes a GitHub
  (`https://github.com/<owner>/<repo>(.git)`, `git@github.com:<owner>/<repo>`) or Cloudflare
  Artifacts (`https://<account>.artifacts.cloudflare.net/git/<namespace>/<repo>.git`) URL, refuses
  userinfo credentials, resolves an allowlisted credential reference from deployment env, clones
  server-side (GitHub tarball API; Artifacts content API packed into a deterministic tar), stores
  the archive as an artifact and returns `{ artifact, reference }`.

Consumer side:

- `resolveArtifact(idOrReference)` -> row (id, digest, producer, classification, disposition,
  location) or `undefined`.
- `readArtifact(idOrReference)` -> `{ artifact, content }` by id.
- `listWorkspaceArtifacts()` -> the unified ledger.
- A chat message validates every `workspace://artifact/<id>` it names at ingest; a dangling
  reference is refused before it enters the chat log.

Agent tools (`packages/workshop-backend/src/agent.ts`, also available to spawned agents):
`publishArtifact`, `cloneArtifact`, `resolveArtifact` — the producer publishes/clones and the
consumer resolves by reference, without a URL or a terminal.

## Clone-URL recognition at message ingest

`OverseerImpl.rewriteCloneUrlsInMessage()` scans a user message's URLs. Only recognized clone targets
are touched: each is cloned and every occurrence of the URL is replaced with the artifact reference.
A URL on a supported clone host that carries userinfo is refused with `credentials_in_url` (its token
is never used, logged or stored, and the message is not stored). An unsupported host is ordinary
text and is left alone. The clone runs before the message is committed, so the chat log and any
transcript never hold the token.

Credentials are references, never values:

| credentialRef     | env secret resolved           | source                   |
|-------------------|-------------------------------|--------------------------|
| `github-token`    | `CLONE_GITHUB_TOKEN`          | GitHub tarball API (Authorization: Bearer) |
| `artifacts-token` | `CLONE_ARTIFACTS_TOKEN`       | Cloudflare Artifacts `/content` API (Authorization: Bearer) |

Only these allowlisted names resolve; a raw token is refused as an unknown reference. Tokens are
sent only in an `Authorization` header, never in a URL. With `CLONE_GITHUB_TOKEN` unset, public
GitHub clones still work unauthenticated; Cloudflare Artifacts refuses with
`credential_unavailable`. The stored source URL is sanitized (https, no userinfo, query or
fragment).

## The chat card

`packages/workshop-frontend/src/features/artifacts/WorkspaceArtifactCard.tsx`, rendered by
`ChatInterface` for each `workspace://artifact/<id>` in a message: the card resolves the id via
`resolveArtifact`, shows producer, digest, disposition and location, **Open** reads the bytes by id
(text preview, or a download for binary artifacts), and **Send to agent** puts the same reference
back in front of the agent. No URL is fetched to resolve the card.

## Owner layer (where each piece lives)

- **Workspace storage / ledger / publish-resolve / clone handler / chat card**:
  `cloudflare-os` (`packages/workshop-backend`, `workshop-shared`, `workshop-frontend`). This is the
  deliverable branch `feat/artifact-handoff-v0.1` on top of `feat/upload-disclosure-v0.1`.
- **The DSH chat (this GUI)** is the installed application (its running build is the packaged app,
  not `C:\Apps\GGharness`), and the checkout at `C:\Apps\GGharness` is upstream deepseek-harness at
  master `da0d984` with a dirty tree. Changing DSH source here would neither rebuild nor reinstall
  the running GUI in this session, and it is a separate repository; the DSH `ui-attachment` /
  `ui-deliverables` card ("Preview in sidebar") has no artifact reference resolution to extend
  in the delivered workspace. The DSH-side consumer (and a Host clone handler in the desktop Host)
  is therefore a follow-up, stated below.
- **AI OS Desktop plugin** `plugins/aios-desktop` is a virtual desktop with icon windows; it has no
  chat message, attachment card or artifact surface. **`C:\Apps\AI-OS-SHELL`** is a built deploy
  artifact (not a git repository, no `.git`), so it cannot be the delivered branch.

## Residual gaps / follow-ups

1. **Clone floor is an archive, not a git worktree.** The cloned repository is stored as one
   artifact (`.tar.gz` for GitHub, `.tar` for Artifacts); unpacking it into a gadget or worktree is
   not part of v0.1.
2. **Deployment secrets are not bootstrapped.** v0.1 reads `CLONE_GITHUB_TOKEN` /
   `CLONE_ARTIFACTS_TOKEN` if the deployment sets them. No credential-store binding is added and no
   secret is created; a private GitHub or any Artifacts clone fails closed until the deployment
   provides the named secret.
3. **DSH chat / desktop Host integration.** Recognizing a clone URL in the DSH chat and a Host-side
   clone handler in the desktop Host are not changed here (reasons above). The Workshop backend's
   recognition covers the Workshop chat.
4. **Interface labelling.** The bin/UI still labels the publication surface `workspace://artifact/<id>`
   as a card/reference; it is not a `web+` or clickable URL by design (capability by reference).
5. **The UploadBin** still lists the T-700 upload-disclosure rows; agent artifacts appear in the
   unified ledger API and the chat card, not yet in the bin list.

## Verification (this workspace clone, 2026-12-24)

- `pnpm exec tsc -p packages/workshop-shared/tsconfig.json --noEmit` — exit 0.
- `pnpm exec tsc -p packages/workshop-frontend/tsconfig.json --noEmit` — exit 0.
- `pnpm exec tsc -p packages/workshop-frontend/tsconfig.vite.json --noEmit` — exit 0.
- `pnpm exec tsc -p packages/workshop-backend/tsconfig.json --noEmit` — only the pre-existing
  missing generated-module errors (`src/generated/bundled-blueprints.ts`,
  `src/generated/browser-export-page.js`); the generator scripts spawn esbuild and fail in this
  sandbox with `EPERM` (spawn denied). No error in a file changed here.
- Pure rule verification under Node type-stripping (the same assertions as
  `__tests__/workspace-artifacts-rules.test.ts`, run from `.tmp/artifact-handoff-v0.1` with
  `node --import ./probe-loader.mjs ./verify-artifacts.mts`; the loader and script live outside
  the repository): **54 checks passed**.
- `vitest` could not start in this sandbox: Vite's config loader spawns esbuild and the sandbox
  returns `spawn EPERM`. The new tests are therefore **authored, not executed here**:
  `packages/workshop-backend/__tests__/workspace-artifacts-rules.test.ts`,
  `packages/workshop-backend/__tests__/workspace-artifacts.test.ts` (workerd),
  `packages/workshop-frontend/src/features/artifacts/WorkspaceArtifactCard.test.tsx` (jsdom).
  Run them in WSL / the prepared environment:
  `pnpm --filter @gadgets/workshop-backend test:run` and
  `pnpm --filter @gadgets/workshop-frontend test:run`.
- `pnpm lint` / the full build were not run (they invoke Vite+ / esbuild subprocesses and the
  missing generated modules). Run `pnpm lint` and the affected package builds in WSL.
