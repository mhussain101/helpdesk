// /components (#223) is for the people who build ChatNow: here and on previews, never on the live site.
import { afterEach, describe, expect, it, vi } from "vitest";
import ComponentsPage from "./page";

afterEach(() => vi.unstubAllEnvs());

describe("the components page", () => {
  it("is not found on the live site", () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(() => ComponentsPage()).toThrow("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it.each(["preview", "development", ""])("is there when VERCEL_ENV is %j", (env) => {
    vi.stubEnv("VERCEL_ENV", env);
    expect(ComponentsPage()).toBeTruthy();
  });
});
