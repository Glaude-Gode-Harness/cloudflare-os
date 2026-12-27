/**
 * Rally-Stage Gated Runbook Specification & Deterministic State Machine
 *
 * Metaphor: A single-run rally stage, left-to-right, five sectors, five gates.
 * Use case: Installing, configuring, and validating an open-source local instance
 * of Cloudflare OS (referencing Glaude-Gode-Harness/cloudflare-os).
 *
 * Non-negotiable gate states (mutually exclusive):
 *   locked   — cannot run; upstream not passed (or pre-check errored)
 *   cleared  — checks satisfied, awaiting human decision
 *   passed   — human passed it, evidence stamped, downstream unlocked
 *   failed   — human failed it, stage red-flagged
 */

export type GateState = 'locked' | 'cleared' | 'passed' | 'failed';

export interface ScopedCapability {
  type: 'function';
  name: string;
  description: string;
  strict: true;
  parameters: {
    type: 'object';
    properties: Record<
      string,
      {
        type: string;
        description: string;
        enum?: string[];
      }
    >;
    required: string[];
    additionalProperties: false;
  };
}

export interface ProposedAgentCall {
  toolName: string;
  summary: string;
  arguments: Record<string, string | number | boolean | string[]>;
}

export interface SectorAuthorityScope {
  scopeId: string;
  summary: string;
  permitted: string[];
  denied: string[];
}

export interface SectorCheckItem {
  id: string;
  label: string;
  failureExample: string;
}

export interface RallySectorSpec {
  index: number;
  id: string;
  gateCode: string;
  sectorNumber: string;
  shortName: string;
  title: string;
  paceNoteCallout: string;
  checks: SectorCheckItem[];
  instructions: string[];
  contextNotes: string[];
  authority: SectorAuthorityScope;
  exposedCapabilities: ScopedCapability[];
  proposedNextCall: ProposedAgentCall;
  stampedEvidenceTemplate: Record<string, string | number | boolean | string[]>;
  evidenceHeadline: string;
  retryCostNote: string;
  validationContract: string;
}

export interface GateRecord {
  state: GateState;
  checksPassedCount: number;
  totalChecksCount: number;
  evidence: Record<string, string | number | boolean | string[]> | null;
  evidenceSummary: string | null;
  stampedAt: string | null;
  stampedBy: string | null;
  stampedScopeRev: number | null;
  failReason: string | null;
  failedAt: string | null;
  checkError: {
    checkId: string;
    checkLabel: string;
    detail: string;
  } | null;
}

export interface StewardLedgerEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: 'passed' | 'failed' | 'retried' | 'error' | 'stale_rerun' | 'reset';
  gateCode: string;
  sectorName: string;
  detail: string;
  evidenceSummary?: string;
}

export interface PersistedStageState {
  stageName: string;
  scopeRevision: number;
  gates: GateRecord[];
  ledger: StewardLedgerEntry[];
  ignoredUndecidedGateIndex: number | null;
  ignoredAt: string | null;
  entitlementDenied: boolean;
}

export interface ControllableDimension {
  dimension: 'Visibility' | 'Capability' | 'Progress';
  controlledBy: string;
  mechanism: string;
}

export const STAGE_NAME = 'Cloudflare OS Local Stage';
export const REQUIRED_ENTITLEMENT = 'operator:cloudflare-os-local-stage';
export const RALLY_STAGE_STORAGE_KEY = 'aios.rally_stage_state.v1';

export const RALLY_SECTORS: RallySectorSpec[] = [
  {
    index: 0,
    id: 'preflight',
    gateCode: 'G1',
    sectorNumber: '01',
    shortName: 'Preflight',
    title: 'Host Runtime & Port Preflight',
    paceNoteCallout: 'Narrow entry — read-only host probe, no filesystem writes',
    checks: [
      {
        id: 'runtime_versions',
        label: 'Node.js >= 24.x, pnpm >= 11.x, and Git binaries present',
        failureExample: 'check_runtime_versions timed out reading local toolchain PATH',
      },
      {
        id: 'port_8787_free',
        label: 'Loopback socket 127.0.0.1:8787 is unbound',
        failureExample: 'check_port_availability failed: port 8787 already bound by PID 4812',
      },
    ],
    instructions: [
      'Inspect local Node.js, pnpm, and Git versions without mutating host configuration.',
      'Verify loopback TCP port 8787 is free before any workspace checkout or runtime boot.',
      'Return structured preflight readings for human gate sign-off.',
    ],
    contextNotes: [
      'Target instance: Cloudflare OS open-source local workspace (Node 24+, pnpm 11+, Wrangler/workerd).',
      'Local server binds strictly to http://127.0.0.1:8787.',
    ],
    authority: {
      scopeId: 'read:host_runtime',
      summary: 'Read-only toolchain and loopback socket checks',
      permitted: ['Read CLI version output', 'Inspect local TCP port 8787 availability'],
      denied: ['Repository cloning or filesystem writes', 'Dependency installation', 'Starting worker daemons'],
    },
    exposedCapabilities: [
      {
        type: 'function',
        name: 'check_runtime_versions',
        description: 'Reads local Node.js, pnpm, and Git version strings without modifying host state.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            binaries: {
              type: 'array',
              description: 'CLI binaries to query (node, pnpm, git).',
            },
          },
          required: ['binaries'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'check_port_availability',
        description: 'Confirms whether a loopback TCP port is currently unbound.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            host: { type: 'string', description: 'Loopback address (127.0.0.1).' },
            port: { type: 'number', description: 'TCP port to check (8787).' },
          },
          required: ['host', 'port'],
          additionalProperties: false,
        },
      },
    ],
    proposedNextCall: {
      toolName: 'check_port_availability',
      summary: 'Confirm loopback port 8787 is unbound before advancing to Sector 02',
      arguments: {
        host: '127.0.0.1',
        port: 8787,
      },
    },
    stampedEvidenceTemplate: {
      node_version: '24.2.0',
      pnpm_version: '11.0.4',
      git_version: '2.48.1',
      port_8787_free: true,
      host_arch: 'linux-x64',
    },
    evidenceHeadline: 'Node 24.2 · pnpm 11.0 · port 8787 free',
    retryCostNote: 'Re-running Sector 01 repeats read-only host binary and port probes (~3s) and requires a fresh human pass.',
    validationContract: 'Node >= 24, pnpm >= 11, and loopback port 8787 unbound.',
  },
  {
    index: 1,
    id: 'acquire_repo',
    gateCode: 'G2',
    sectorNumber: '02',
    shortName: 'Acquire Repo',
    title: 'Repository Checkout & Facet Audit',
    paceNoteCallout: 'Isolated checkout into /workspace/cloudflare-os, manifest read only',
    checks: [
      {
        id: 'git_checkout_clean',
        label: 'Shallow clone reaches target commit in isolated workspace',
        failureExample: 'git_clone_repo failed: upstream handshake interrupted before HEAD resolved',
      },
      {
        id: 'workspace_manifest_valid',
        label: 'pnpm-workspace.yaml enumerates router, kernel, backend, gatekeepers',
        failureExample: 'read_workspace_manifest failed: gatekeepers workspace facet missing',
      },
    ],
    instructions: [
      'Clone Glaude-Gode-Harness/cloudflare-os into /workspace/cloudflare-os at depth 1.',
      'Parse pnpm-workspace.yaml and verify all four required facets are present.',
      'Do not run install scripts or lifecycle hooks during this sector.',
    ],
    contextNotes: [
      'Reference repository: Glaude-Gode-Harness/cloudflare-os.',
      'Required workspace facets: router, kernel, backend, gatekeepers.',
    ],
    authority: {
      scopeId: 'fs:clone_isolated',
      summary: 'Scoped repository clone and workspace manifest read',
      permitted: ['Shallow clone into /workspace/cloudflare-os', 'Read pnpm-workspace.yaml'],
      denied: ['Running pnpm install or postinstall scripts', 'Starting local worker runtime', 'Writing outside /workspace'],
    },
    exposedCapabilities: [
      {
        type: 'function',
        name: 'git_clone_repo',
        description: 'Clones an approved HTTPS Git repository into an isolated workspace directory.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            repo_url: { type: 'string', description: 'Approved HTTPS repository URL.' },
            target_dir: { type: 'string', description: 'Isolated destination path under /workspace.' },
            depth: { type: 'number', description: 'Shallow clone depth (1).' },
          },
          required: ['repo_url', 'target_dir', 'depth'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'read_workspace_manifest',
        description: 'Reads pnpm-workspace.yaml and returns discovered workspace packages.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            workspace_dir: { type: 'string', description: 'Workspace root path.' },
          },
          required: ['workspace_dir'],
          additionalProperties: false,
        },
      },
    ],
    proposedNextCall: {
      toolName: 'read_workspace_manifest',
      summary: 'Audit workspace facets inside /workspace/cloudflare-os',
      arguments: {
        workspace_dir: '/workspace/cloudflare-os',
      },
    },
    stampedEvidenceTemplate: {
      repo_url: 'https://github.com/Glaude-Gode-Harness/cloudflare-os',
      commit_sha: 'a94f2c1',
      workspace_dir: '/workspace/cloudflare-os',
      facets_detected: ['router', 'kernel', 'backend', 'gatekeepers'],
      manifest_valid: true,
    },
    evidenceHeadline: 'Commit a94f2c1 · 4 facets verified',
    retryCostNote: 'Re-running Sector 02 cleans /workspace/cloudflare-os, repeats the shallow clone (~8s), and requires a fresh human pass.',
    validationContract: 'Clean checkout with router, kernel, backend, and gatekeepers facets present.',
  },
  {
    index: 2,
    id: 'install_deps',
    gateCode: 'G3',
    sectorNumber: '03',
    shortName: 'Install Deps',
    title: 'Frozen Lockfile & Binary Resolution',
    paceNoteCallout: 'Wider lane (3 capabilities) — frozen install + lockfile & workerd verification',
    checks: [
      {
        id: 'frozen_install_ok',
        label: 'pnpm install --frozen-lockfile exits cleanly across workspace',
        failureExample: 'pnpm_install_workspace failed: lockfile drift detected on @cloudflare/workerd',
      },
      {
        id: 'workerd_binary_verified',
        label: 'Lockfile SHA-256 and native workerd runtime binary verified',
        failureExample: 'inspect_workerd_binary failed: native binary checksum mismatch',
      },
    ],
    instructions: [
      'Execute pnpm install --frozen-lockfile strictly inside /workspace/cloudflare-os.',
      'Compute pnpm-lock.yaml SHA-256 digest and confirm Wrangler v4+ resolution.',
      'Inspect the native workerd binary before runtime launch capabilities are granted.',
    ],
    contextNotes: [
      'Frozen lockfile enforcement blocks transitive drift across all four workspace facets.',
      'Wrangler and workerd binaries must pass integrity verification before boot.',
    ],
    authority: {
      scopeId: 'pkg:pnpm_frozen_install',
      summary: 'Locked workspace package resolution and binary verification',
      permitted: ['Run pnpm install --frozen-lockfile', 'Hash pnpm-lock.yaml', 'Verify workerd binary'],
      denied: ['Starting network listeners', 'Remote Cloudflare deployment', 'Global package mutations'],
    },
    exposedCapabilities: [
      {
        type: 'function',
        name: 'pnpm_install_workspace',
        description: 'Installs workspace packages strictly against the existing pnpm-lock.yaml.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            workspace_dir: { type: 'string', description: 'Validated workspace root directory.' },
            frozen_lockfile: { type: 'boolean', description: 'Must be true for deterministic install.' },
          },
          required: ['workspace_dir', 'frozen_lockfile'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'verify_lockfile_integrity',
        description: 'Hashes pnpm-lock.yaml and checks package count against expected graph.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            workspace_dir: { type: 'string', description: 'Validated workspace root directory.' },
          },
          required: ['workspace_dir'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'inspect_workerd_binary',
        description: 'Verifies local Wrangler and native workerd executable readiness.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            workspace_dir: { type: 'string', description: 'Validated workspace root directory.' },
          },
          required: ['workspace_dir'],
          additionalProperties: false,
        },
      },
    ],
    proposedNextCall: {
      toolName: 'inspect_workerd_binary',
      summary: 'Verify native workerd binary integrity inside /workspace/cloudflare-os',
      arguments: {
        workspace_dir: '/workspace/cloudflare-os',
      },
    },
    stampedEvidenceTemplate: {
      packages_resolved: 418,
      lockfile_sha256: '8f3c91d4b0a2e91a',
      wrangler_version: '4.14.0',
      workerd_binary: 'verified',
      install_exit_code: 0,
    },
    evidenceHeadline: '418 pkgs · workerd verified · exit 0',
    retryCostNote: 'Re-running Sector 03 re-verifies pnpm store links and lockfile digest (~15–25s) and requires a fresh human pass.',
    validationContract: 'Frozen install exit code 0, valid lockfile SHA-256, and ready workerd binary.',
  },
  {
    index: 3,
    id: 'boot_local',
    gateCode: 'G4',
    sectorNumber: '04',
    shortName: 'Boot Local',
    title: 'Local workerd Runtime Boot',
    paceNoteCallout: 'Tight corridor — loopback 127.0.0.1:8787 launch and log tail only',
    checks: [
      {
        id: 'workerd_bound_loopback',
        label: 'pnpm run-local binds cleanly to 127.0.0.1:8787',
        failureExample: 'start_local_workerd failed: isolate bind timeout on 127.0.0.1:8787',
      },
      {
        id: 'zero_boot_exceptions',
        label: 'All 4 worker isolates report ready with no unhandled exceptions',
        failureExample: 'read_runtime_boot_logs detected 2 unhandled Durable Object boot errors',
      },
    ],
    instructions: [
      'Start the local Cloudflare OS runtime via pnpm run-local bound strictly to 127.0.0.1:8787.',
      'Tail structured startup logs until all four worker isolates report ready.',
      'Confirm zero unhandled startup exceptions before unlocking live validation probes.',
    ],
    contextNotes: [
      'pnpm run-local boots the multi-worker stack strictly in local developer mode.',
      'Local Durable Object SQLite state stays isolated inside the workspace directory.',
    ],
    authority: {
      scopeId: 'runtime:workerd_loopback',
      summary: 'Local loopback worker process startup and log inspection',
      permitted: ['Launch pnpm run-local on 127.0.0.1:8787', 'Read bounded worker startup logs'],
      denied: ['Public 0.0.0.0 interface binding', 'Remote wrangler deploy', 'Source file edits'],
    },
    exposedCapabilities: [
      {
        type: 'function',
        name: 'start_local_workerd',
        description: 'Starts the local Cloudflare OS workerd stack bound to loopback 127.0.0.1:8787.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            workspace_dir: { type: 'string', description: 'Workspace directory.' },
            script: { type: 'string', description: 'Workspace script.', enum: ['run-local'] },
            bind_host: { type: 'string', description: 'Must be 127.0.0.1.' },
          },
          required: ['workspace_dir', 'script', 'bind_host'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'read_runtime_boot_logs',
        description: 'Reads bounded structured startup log entries from the local workerd supervisor.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            max_lines: { type: 'number', description: 'Maximum log lines (1-200).' },
          },
          required: ['max_lines'],
          additionalProperties: false,
        },
      },
    ],
    proposedNextCall: {
      toolName: 'read_runtime_boot_logs',
      summary: 'Confirm all 4 isolates booted cleanly with zero startup errors',
      arguments: {
        max_lines: 60,
      },
    },
    stampedEvidenceTemplate: {
      command: 'pnpm run-local',
      bind_address: 'http://127.0.0.1:8787',
      worker_isolates_ready: 4,
      boot_duration_ms: 1420,
      unhandled_errors: 0,
    },
    evidenceHeadline: '127.0.0.1:8787 · 4 isolates ready',
    retryCostNote: 'Re-running Sector 04 restarts local workerd isolates (~5s) while keeping upstream checkout and dependencies intact.',
    validationContract: 'Loopback 127.0.0.1:8787 bound, 4 isolates ready, zero unhandled boot errors.',
  },
  {
    index: 4,
    id: 'validate_os',
    gateCode: 'G5',
    sectorNumber: '05',
    shortName: 'Validate OS',
    title: 'Live Probe & Gatekeeper Verification',
    paceNoteCallout: 'Final sector to flying finish — read-only probes + signed attestation',
    checks: [
      {
        id: 'http_health_200',
        label: 'HTTP GET http://127.0.0.1:8787/health returns 200 OK',
        failureExample: 'probe_http_endpoint returned HTTP 503 from local router worker',
      },
      {
        id: 'gatekeeper_contract_ok',
        label: 'Sandbox isolation and gatekeeper policy boundaries verified',
        failureExample: 'validate_gatekeeper_contract failed: disallowed route did not return 403',
      },
    ],
    instructions: [
      'Probe http://127.0.0.1:8787/health and verify 200 OK response within local latency budget.',
      'Execute the gatekeeper sandbox verifier to confirm unauthorized calls are rejected.',
      'Issue the final structured stage attestation to reach the flying finish.',
    ],
    contextNotes: [
      'Passing Gate G5 completes the single-run stage at the flying finish line.',
      'No destructive mutations or external egress are permitted in this final sector.',
    ],
    authority: {
      scopeId: 'verify:http_and_policy',
      summary: 'Read-only loopback HTTP probes, contract check, and final attestation',
      permitted: ['GET probes to 127.0.0.1:8787', 'Run gatekeeper boundary assertions', 'Issue stage attestation'],
      denied: ['Mutating worker bindings', 'Disabling gatekeeper rules', 'External network egress'],
    },
    exposedCapabilities: [
      {
        type: 'function',
        name: 'probe_http_endpoint',
        description: 'Sends a read-only HTTP GET probe to the running local Cloudflare OS server.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            url: { type: 'string', description: 'Loopback URL under http://127.0.0.1:8787.' },
            expected_status: { type: 'number', description: 'Expected HTTP status code (200).' },
          },
          required: ['url', 'expected_status'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'validate_gatekeeper_contract',
        description: 'Verifies sandbox isolation and rejects unauthorized scope probes.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            target_origin: { type: 'string', description: 'Local origin http://127.0.0.1:8787.' },
            strict_isolation: { type: 'boolean', description: 'Enforce strict sandbox checks.' },
          },
          required: ['target_origin', 'strict_isolation'],
          additionalProperties: false,
        },
      },
      {
        type: 'function',
        name: 'issue_stage_attestation',
        description: 'Compiles the final signed readiness summary from all five validated gates.',
        strict: true,
        parameters: {
          type: 'object',
          properties: {
            stage_id: { type: 'string', description: 'Identifier of the local stage run.' },
          },
          required: ['stage_id'],
          additionalProperties: false,
        },
      },
    ],
    proposedNextCall: {
      toolName: 'validate_gatekeeper_contract',
      summary: 'Confirm sandbox isolation & gatekeeper policy enforcement on 127.0.0.1:8787',
      arguments: {
        target_origin: 'http://127.0.0.1:8787',
        strict_isolation: true,
      },
    },
    stampedEvidenceTemplate: {
      http_health_status: 200,
      sandbox_isolation: 'verified',
      gatekeeper_policies_enforced: true,
      latency_p95_ms: 18,
      stage_attestation: 'FLYING_FINISH_VERIFIED',
    },
    evidenceHeadline: 'HTTP 200 · sandbox & policy verified',
    retryCostNote: 'Re-running Sector 05 repeats read-only HTTP and gatekeeper probes (~4s) against the running local instance.',
    validationContract: 'HTTP 200 health check and strict gatekeeper sandbox verification passed.',
  },
];

export const ALL_STAGE_CAPABILITIES: Array<{
  name: string;
  gateCode: string;
  sectorIndex: number;
}> = RALLY_SECTORS.flatMap((sector) =>
  sector.exposedCapabilities.map((cap) => ({
    name: cap.name,
    gateCode: sector.gateCode,
    sectorIndex: sector.index,
  }))
);

export const TOTAL_STAGE_CAPABILITIES = ALL_STAGE_CAPABILITIES.length;

export const CONTROLLABLE_DIMENSIONS: ControllableDimension[] = [
  {
    dimension: 'Visibility',
    controlledBy: 'Context & Pace Notes',
    mechanism:
      'Each Responses API call receives only the current sector instructions and stamped evidence from passed upstream gates.',
  },
  {
    dimension: 'Capability',
    controlledBy: 'Authorized Lane & Withheld Shoulder',
    mechanism:
      'Exposed tool count sets the authorized lane width; every out-of-sector capability remains withheld on the hatched shoulder.',
  },
  {
    dimension: 'Progress',
    controlledBy: 'Deterministic Gate Controller & Human Steward',
    mechanism:
      'Pre-checks clear a gate, but only an explicit human gate pass stamps evidence and advances the stage to the next sector.',
  },
];

export function createInitialStageState(): PersistedStageState {
  return {
    stageName: STAGE_NAME,
    scopeRevision: 1,
    gates: RALLY_SECTORS.map((sector, idx) => ({
      state: idx === 0 ? 'cleared' : 'locked',
      checksPassedCount: idx === 0 ? sector.checks.length : 0,
      totalChecksCount: sector.checks.length,
      evidence: null,
      evidenceSummary: null,
      stampedAt: null,
      stampedBy: null,
      stampedScopeRev: null,
      failReason: null,
      failedAt: null,
      checkError: null,
    })),
    ledger: [],
    ignoredUndecidedGateIndex: null,
    ignoredAt: null,
    entitlementDenied: false,
  };
}

export function loadPersistedStageState(): PersistedStageState {
  try {
    const raw = window.sessionStorage.getItem(RALLY_STAGE_STORAGE_KEY);
    if (!raw) return createInitialStageState();
    const parsed = JSON.parse(raw) as PersistedStageState;
    if (!parsed || !Array.isArray(parsed.gates) || parsed.gates.length !== RALLY_SECTORS.length) {
      return createInitialStageState();
    }
    return parsed;
  } catch {
    return createInitialStageState();
  }
}

export function savePersistedStageState(state: PersistedStageState): void {
  try {
    window.sessionStorage.setItem(RALLY_STAGE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / iframe restrictions
  }
}

export function markClearedGateIgnoredIfUndecided(): void {
  const current = loadPersistedStageState();
  if (current.entitlementDenied) return;
  const clearedIdx = current.gates.findIndex((g) => g.state === 'cleared');
  if (clearedIdx === -1) return;
  savePersistedStageState({
    ...current,
    ignoredUndecidedGateIndex: clearedIdx,
    ignoredAt: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
  });
}

export function getCurrentSectorIndex(gates: GateRecord[]): number {
  const failedIdx = gates.findIndex((g) => g.state === 'failed');
  if (failedIdx !== -1) return failedIdx;
  const clearedIdx = gates.findIndex((g) => g.state === 'cleared');
  if (clearedIdx !== -1) return clearedIdx;
  const erroredIdx = gates.findIndex((g) => g.checkError !== null);
  if (erroredIdx !== -1) return erroredIdx;
  const firstLockedIdx = gates.findIndex((g) => g.state === 'locked');
  if (firstLockedIdx !== -1) return firstLockedIdx;
  return gates.length - 1;
}

export function isFlyingFinish(gates: GateRecord[]): boolean {
  return gates.every((g) => g.state === 'passed');
}

export function isGateEvidenceStale(
  gate: GateRecord,
  currentScopeRevision: number
): boolean {
  return (
    gate.state === 'passed' &&
    gate.stampedScopeRev !== null &&
    gate.stampedScopeRev < currentScopeRevision
  );
}

export interface BoundedRequestPreview {
  endpoint: 'POST /v1/responses';
  model: string;
  instructions: string;
  input: Array<{ role: 'developer' | 'user'; content: string }>;
  tools: ScopedCapability[];
  tool_choice: 'auto' | 'none';
  metadata: {
    stage: string;
    sector: string;
    gate_code: string;
    gate_state: GateState;
    authority_scope: string;
    scope_revision: number;
    exposed_capabilities: number;
    withheld_capabilities: number;
  };
}

export function buildSectorBoundedRequest(
  state: PersistedStageState,
  sectorIndex: number
): BoundedRequestPreview {
  const sector = RALLY_SECTORS[sectorIndex];
  const gate = state.gates[sectorIndex];

  const priorStampedEvidence = RALLY_SECTORS.slice(0, sectorIndex)
    .map((upstream, idx) => ({
      gate: upstream.gateCode,
      sector: upstream.shortName,
      scope_rev: state.gates[idx].stampedScopeRev,
      evidence: state.gates[idx].state === 'passed' ? state.gates[idx].evidence : null,
    }))
    .filter((item) => item.evidence !== null);

  if (gate.state === 'locked') {
    return {
      endpoint: 'POST /v1/responses',
      model: 'gpt-5-mini',
      instructions: `Withheld — Gate ${sector.gateCode} (${sector.shortName}) is locked until upstream gates are passed.`,
      input: [
        {
          role: 'developer',
          content: JSON.stringify(
            {
              gate_state: 'locked',
              check_error: gate.checkError,
              upstream_stamped_count: priorStampedEvidence.length,
            },
            null,
            2
          ),
        },
      ],
      tools: [],
      tool_choice: 'none',
      metadata: {
        stage: state.stageName,
        sector: `${sector.sectorNumber} · ${sector.shortName}`,
        gate_code: sector.gateCode,
        gate_state: 'locked',
        authority_scope: 'none (withheld)',
        scope_revision: state.scopeRevision,
        exposed_capabilities: 0,
        withheld_capabilities: TOTAL_STAGE_CAPABILITIES,
      },
    };
  }

  return {
    endpoint: 'POST /v1/responses',
    model: 'gpt-5-mini',
    instructions: [
      `SECTOR ${sector.sectorNumber}: ${sector.title}`,
      `AUTHORITY: ${sector.authority.scopeId} (rev ${state.scopeRevision})`,
      ...sector.instructions.map((line, i) => `${i + 1}. ${line}`),
      `CONTRACT: ${sector.validationContract}`,
    ].join('\n'),
    input: [
      {
        role: 'developer',
        content: JSON.stringify(
          {
            pace_notes: sector.contextNotes,
            upstream_stamped_evidence: priorStampedEvidence,
            ...(gate.failReason ? { red_flag_reason: gate.failReason } : {}),
            ...(gate.evidence ? { sector_stamped_evidence: gate.evidence } : {}),
          },
          null,
          2
        ),
      },
      {
        role: 'user',
        content: `Prepare and execute bounded Sector ${sector.sectorNumber} (${sector.shortName}) using only authorized capabilities.`,
      },
    ],
    tools: sector.exposedCapabilities,
    tool_choice: 'auto',
    metadata: {
      stage: state.stageName,
      sector: `${sector.sectorNumber} · ${sector.shortName}`,
      gate_code: sector.gateCode,
      gate_state: gate.state,
      authority_scope: sector.authority.scopeId,
      scope_revision: state.scopeRevision,
      exposed_capabilities: sector.exposedCapabilities.length,
      withheld_capabilities: TOTAL_STAGE_CAPABILITIES - sector.exposedCapabilities.length,
    },
  };
}
