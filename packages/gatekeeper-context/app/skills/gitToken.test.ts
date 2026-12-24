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
});
