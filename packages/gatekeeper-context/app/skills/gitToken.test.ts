import { describe, expect, it } from "vitest";
import { gitBasicPassword } from "./gitToken";

describe("gitBasicPassword", () => {
  it("drops the expiry suffix an Artifacts token carries for Bearer auth", () => {
    // Repo tokens are `art_v2_<route>_<40 hex>?expires=<unix seconds>`.
    expect(gitBasicPassword("art_v2_x_0123456789abcdef0123456789abcdef01234567?expires=1799999999"))
      .toBe("art_v2_x_0123456789abcdef0123456789abcdef01234567");
  });

  it("leaves a token with no expiry suffix as it is", () => {
    expect(gitBasicPassword("secret")).toBe("secret");
  });

  it("refuses a token whose secret before `?` is empty instead of returning an empty password", () => {
    // A token beginning with `?` has no Basic-auth portion; an empty password must never reach the
    // mirror or the copied credentials.
    expect(() => gitBasicPassword("?expires=1799999999")).toThrow(/no secret before `\?expires=`/);
    expect(() => gitBasicPassword("?")).toThrow(/no secret before `\?expires=`/);
  });

  it("refuses an empty token", () => {
    expect(() => gitBasicPassword("")).toThrow(/no secret before `\?expires=`/);
  });

  it("keeps a `?` after the secret only as the start of the suffix", () => {
    // The first `?` ends the Basic password; anything after it (the expiry) is dropped.
    expect(gitBasicPassword("art_v2_x_abc?expires=1799999999?extra=1")).toBe("art_v2_x_abc");
  });
});
