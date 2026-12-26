// Configuration for sign-in via authentication gatekeepers (an optional, additive login feature).
//
// Authentication is provided by gatekeepers (e.g. "google", "github", "cloudflare") that advertise
// `providesAuth`. A deployment opts specific gatekeepers into the login UI via the AUTH_GATEKEEPERS
// allowlist (comma-separated vendor ids). When set, each listed, auth-capable gatekeeper gets a
// "Continue with ..." button alongside the normal username/password form (unless password auth is
// disabled). All OFF by default.

import { createWorkshopLogger } from "../observability";

const logger = createWorkshopLogger("workshop.auth");

/**
 * Parse the AUTH_GATEKEEPERS allowlist into a list of gatekeeper vendor ids (lowercased). These are
 * the gatekeepers permitted to drive sign-in; a vendor must also actually advertise `providesAuth`
 * to be offered. Empty when unset.
 */
export function getAuthGatekeeperAllowlist(env: Cloudflare.Env): string[] {
  const raw = (env as { AUTH_GATEKEEPERS?: string }).AUTH_GATEKEEPERS;
  if (!raw) return [];
  return raw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean);
}

/** Whether the deployment has opted any gatekeeper into sign-in. */
export function hasAuthGatekeepers(env: Cloudflare.Env): boolean {
  return getAuthGatekeeperAllowlist(env).length > 0;
}

/**
 * Whether the user `name` is one of the deployment admins the ADMINS binding lists. Names match
 * regardless of the case of ASCII letters, as Cloudflare Access matches its email rules: the
 * list is typed by hand, while a sign-in names its user by the email as the identity provider
 * spells it, or by a password username, which is stored lowercased. False for an empty or absent
 * name.
 */
export function isDeploymentAdmin(env: Cloudflare.Env, name: string | undefined): boolean {
  if (!name || !env.ADMINS) return false;
  let admins = parseUserList(env.ADMINS);
  if (!admins) throw new TypeError("ADMINS must be configured as an array of usernames.");
  return listsUser(admins, name);
}

/**
 * Whether the user `name` is a super admin: a deployment admin (isDeploymentAdmin()) whom the
 * SUPER_ADMINS binding also lists, in ADMINS's format and matched as ADMINS is. Only a super admin
 * approves a request to read a workspace's content without its owner. Unset or empty, it names no
 * one; a value that is not a list of strings names no one either, and is logged as an error (once
 * per isolate, never the value), so that a misconfigured list fails closed rather than throwing.
 */
export function isSuperAdmin(env: Cloudflare.Env, name: string | undefined): boolean {
  // Only an absent or blank binding is unset: a JSON binding of null, false or 0 is malformed.
  let raw: unknown = env.SUPER_ADMINS;
  if (!isDeploymentAdmin(env, name) || raw === undefined || raw === "") return false;
  let superAdmins = parseUserList(raw);
  if (!superAdmins?.every(entry => typeof entry === "string")) {
    if (!reportedInvalidSuperAdmins) {
      reportedInvalidSuperAdmins = true;
      logger.error("SUPER_ADMINS is not an array of usernames, so there are no super admins",
          { event: "admin.access.config.invalid" });
    }
    return false;
  }
  return listsUser(superAdmins!, name!);
}

let reportedInvalidSuperAdmins = false;

/**
 * Whether `name` is one of the deployment's admins', by either list: ADMINS or SUPER_ADMINS, matched
 * as isDeploymentAdmin() matches. `PublicApi.createAccount()` refuses such a name, because ADMINS
 * names who is an admin and nothing else holds the name: on an open deployment, whoever registered
 * an admin's name first would become that admin.
 *
 * SUPER_ADMINS counts even where ADMINS leaves the name out, which grants nothing today
 * (isSuperAdmin() asks both): it is still a name the owner means for an admin, and one that would
 * make whoever held it an admin the day it is added to ADMINS. A malformed list behaves as it does
 * there -- a malformed ADMINS throws, and a malformed SUPER_ADMINS names no one.
 */
export function isAdminName(env: Cloudflare.Env, name: string | undefined): boolean {
  if (isDeploymentAdmin(env, name)) return true;
  // Only an absent or blank binding is unset, as in isSuperAdmin().
  let raw: unknown = env.SUPER_ADMINS;
  if (!name || raw === undefined || raw === "") return false;
  let superAdmins = parseUserList(raw);
  return !!superAdmins?.every(entry => typeof entry === "string") && listsUser(superAdmins!, name);
}

/**
 * Whether this is a local instance rather than a deployment: `pnpm dev-server` (WORKSHOP_ENVIRONMENT
 * "development") or the integration harness ("test"). A deployment never sets it, and must not (see
 * env.d.ts). It states the rule the /api route in server.ts applies inline to the CLI's admins-only
 * limit, and the one `PublicApi.createAccount()` applies to the reservation of admin usernames: on a
 * local instance ADMINS names the developer's own account, which they sign up as.
 */
export function isLocalInstance(env: Cloudflare.Env): boolean {
  return env.WORKSHOP_ENVIRONMENT === "development" || env.WORKSHOP_ENVIRONMENT === "test";
}

// A list of usernames bound as a JSON array or, since `.env` cannot carry a JSON binding, as a
// string that parses as one. Undefined for anything else.
function parseUserList(raw: unknown): unknown[] | undefined {
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return undefined;
    }
  }
  return Array.isArray(raw) ? raw : undefined;
}

const listsUser = (list: unknown[], name: string) => {
  let lowered = asciiLowerCase(name);
  return list.some(entry => typeof entry === "string" && asciiLowerCase(entry) === lowered);
};

// Only ASCII letters are folded: toLowerCase() also folds some other characters onto ASCII ones,
// such as the Kelvin sign onto "k", which would let a look-alike name match an admin's.
const asciiLowerCase = (text: string) => text.replace(/[A-Z]/g, letter => letter.toLowerCase());

/**
 * Whether username/password login + signup is available. Enabled by default. An installation can
 * set DISABLE_PASSWORD_AUTH=true to be OAuth-only — but that only takes effect when at least one
 * auth gatekeeper is allowlisted, otherwise we'd lock everyone out, so password auth stays on.
 */
export function isPasswordAuthEnabled(env: Cloudflare.Env): boolean {
  if (env.DISABLE_PASSWORD_AUTH !== "true") return true;
  return !hasAuthGatekeepers(env);
}
