import { afterEach, describe, expect, it, vi } from "vitest";
import { isDeploymentAdmin, isSuperAdmin } from "../src/auth/config.js";

const withAdmins = (admins: unknown) => ({ ADMINS: admins }) as unknown as Cloudflare.Env;

describe("isDeploymentAdmin", () => {
  it("matches a listed name regardless of case", () => {
    let env = withAdmins(["Jane.Doe@Example.com", "admin"]);
    expect(isDeploymentAdmin(env, "jane.doe@example.com")).toBe(true);
    expect(isDeploymentAdmin(env, "JANE.DOE@EXAMPLE.COM")).toBe(true);
    expect(isDeploymentAdmin(env, "Admin")).toBe(true);
    expect(isDeploymentAdmin(env, "someone@example.com")).toBe(false);
  });

  it("folds only ASCII letters, so a look-alike character matches no admin", () => {
    // The Kelvin sign lowercases to "k" under toLowerCase().
    let env = withAdmins(["kim@example.com"]);
    expect(isDeploymentAdmin(env, "\u212Aim@example.com")).toBe(false);
    expect(isDeploymentAdmin(env, "Kim@example.com")).toBe(true);
  });

  it("reads a list given as a JSON string", () => {
    let env = withAdmins(JSON.stringify(["Admin@Example.com"]));
    expect(isDeploymentAdmin(env, "admin@example.com")).toBe(true);
  });

  it("never takes an empty or absent name for an admin", () => {
    let env = withAdmins([""]);
    expect(isDeploymentAdmin(env, "")).toBe(false);
    expect(isDeploymentAdmin(env, undefined)).toBe(false);
  });

  it("names no admin while the binding is unset, and refuses one that is not a list", () => {
    expect(isDeploymentAdmin(withAdmins(undefined), "admin")).toBe(false);
    expect(() => isDeploymentAdmin(withAdmins(JSON.stringify({ admin: true })), "admin"))
        .toThrow("ADMINS must be configured as an array of usernames.");
  });
});

describe("isSuperAdmin", () => {
  const withSuperAdmins = (superAdmins: unknown, admins: unknown = ["kim@example.com", "grace"]) =>
      ({ ADMINS: admins, SUPER_ADMINS: superAdmins }) as unknown as Cloudflare.Env;

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("names an admin SUPER_ADMINS lists, regardless of case, and no one else", () => {
    let env = withSuperAdmins(["Kim@Example.com"]);
    expect(isSuperAdmin(env, "kim@example.com")).toBe(true);
    expect(isSuperAdmin(env, "KIM@EXAMPLE.COM")).toBe(true);
    expect(isSuperAdmin(env, "grace")).toBe(false);
    expect(isSuperAdmin(env, undefined)).toBe(false);
  });

  it("folds only ASCII letters, as ADMINS is matched", () => {
    expect(isSuperAdmin(withSuperAdmins(["kim@example.com"]), "\u212Aim@example.com")).toBe(false);
  });

  it("reads a list given as a JSON string", () => {
    expect(isSuperAdmin(withSuperAdmins(JSON.stringify(["grace"])), "grace")).toBe(true);
  });

  it("names no one ADMINS leaves out", () => {
    expect(isSuperAdmin(withSuperAdmins(["ada"]), "ada")).toBe(false);
    expect(isSuperAdmin(withSuperAdmins(["ada"], undefined), "ada")).toBe(false);
  });

  it.each([["unset", undefined], ["blank", ""], ["empty", []], ["an empty JSON list", "[]"]])(
      "names no one while it is %s", (_name, superAdmins) => {
    expect(isSuperAdmin(withSuperAdmins(superAdmins), "grace")).toBe(false);
  });

  it.each(["grace", "{\"grace\": true}", { grace: true }, ["grace", null], null, false, 0])(
      "names no one while it is %j, logged once per isolate without the value, and never throws",
      async superAdmins => {
    // A fresh module, so that this value is the isolate's first.
    vi.resetModules();
    let { isSuperAdmin: fresh } = await import("../src/auth/config.js");
    let error = vi.spyOn(console, "error").mockImplementation(() => {});
    for (let check = 0; check < 2; check++) {
      expect(fresh(withSuperAdmins(superAdmins), "grace")).toBe(false);
    }
    expect(error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(error.mock.calls)).toContain("SUPER_ADMINS");
    expect(JSON.stringify(error.mock.calls)).not.toContain("grace");
  });
});

// What signup reserves: a name either list holds is not claimable, so that no one can register an
// admin's account and become that admin.
describe("isAdminName", () => {
  const withLists = (admins: unknown, superAdmins?: unknown) =>
      ({ ADMINS: admins, SUPER_ADMINS: superAdmins }) as unknown as Cloudflare.Env;

  it("names a name ADMINS lists, regardless of case, and no one else", () => {
    let env = withLists(["Jane.Doe@Example.com", "admin"]);
    expect(isAdminName(env, "jane.doe@example.com")).toBe(true);
    expect(isAdminName(env, "ADMIN")).toBe(true);
    expect(isAdminName(env, "someone@example.com")).toBe(false);
  });

  it("folds only ASCII letters, as ADMINS is matched", () => {
    expect(isAdminName(withLists(["kim@example.com"]), "\u212Aim@example.com")).toBe(false);
  });

  it("names a name only SUPER_ADMINS lists, which grants no one admin today", () => {
    let env = withLists(["grace"], ["kim@example.com"]);
    expect(isSuperAdmin(env, "kim@example.com")).toBe(false);
    expect(isAdminName(env, "KIM@example.com")).toBe(true);
  });

  it("reads either list given as a JSON string", () => {
    expect(isAdminName(withLists(JSON.stringify(["admin"])), "admin")).toBe(true);
    expect(isAdminName(withLists(["grace"], JSON.stringify(["admin"])), "admin")).toBe(true);
  });

  it("names no one while the lists are unset or name no one, and never an empty name", () => {
    expect(isAdminName(withLists(undefined), "admin")).toBe(false);
    expect(isAdminName(withLists([]), "admin")).toBe(false);
    expect(isAdminName(withLists(["admin"]), "")).toBe(false);
    expect(isAdminName(withLists(["admin"]), undefined)).toBe(false);
    expect(isAdminName(withLists(["grace"], ""), "grace")).toBe(true);
    expect(isAdminName(withLists(["grace"], ""), "kim")).toBe(false);
  });

  it("names no one while SUPER_ADMINS is malformed, and refuses a malformed ADMINS", () => {
    expect(isAdminName(withLists(["grace"], { kim: true }), "kim")).toBe(false);
    expect(isAdminName(withLists(["grace"], ["kim", null]), "kim")).toBe(false);
    expect(() => isAdminName(withLists({ admin: true }), "admin"))
        .toThrow("ADMINS must be configured as an array of usernames.");
  });
});
