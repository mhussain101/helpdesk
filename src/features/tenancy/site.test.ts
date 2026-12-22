// Which site a request is for (#78, baseline §1g): chatnow.help itself, or one workspace's subdomain.
import { describe, expect, it } from "vitest";
import { requestHost, siteFor, workspaceOrigin } from "./site";

const production = { rootUrl: "https://chatnow.help", preview: false };
const local = { rootUrl: "http://localhost:3000", preview: false };
const preview = { rootUrl: "https://helpdesk-git-feat-m1.vercel.app", preview: true };

describe("siteFor", () => {
  it("is the root site on the app's own address", () => {
    expect(siteFor({ ...production, host: "chatnow.help" })).toEqual({ kind: "root" });
    expect(siteFor({ ...production, host: "www.chatnow.help" })).toEqual({ kind: "root" });
    expect(siteFor({ ...local, host: "localhost:3000" })).toEqual({ kind: "root" });
  });

  it("is a workspace at one subdomain of it, whatever the case or port", () => {
    expect(siteFor({ ...production, host: "acme.chatnow.help" })).toEqual({ kind: "workspace", subdomain: "acme" });
    expect(siteFor({ ...production, host: "Acme.ChatNow.help" })).toEqual({ kind: "workspace", subdomain: "acme" });
    expect(siteFor({ ...local, host: "acme.localhost:3000" })).toEqual({ kind: "workspace", subdomain: "acme" });
  });

  it("is the root site for deeper or other names", () => {
    expect(siteFor({ ...production, host: "a.b.chatnow.help" })).toEqual({ kind: "root" });
    expect(siteFor({ ...production, host: "evilchatnow.help" })).toEqual({ kind: "root" });
    expect(siteFor({ ...production, host: null })).toEqual({ kind: "root" });
  });

  it("on a preview only, is the workspace remembered in the cookie", () => {
    expect(siteFor({ ...preview, host: "helpdesk-git-feat-m1.vercel.app", previewWorkspace: "acme" })).toEqual({
      kind: "workspace",
      subdomain: "acme",
    });
    expect(siteFor({ ...preview, host: "helpdesk-git-feat-m1.vercel.app" })).toEqual({ kind: "root" });
    // Production ignores the cookie.
    expect(siteFor({ ...production, host: "chatnow.help", previewWorkspace: "acme" })).toEqual({ kind: "root" });
  });
});

describe("requestHost", () => {
  it("prefers x-forwarded-host, which survives Next's redirect after a server action, to host", () => {
    expect(requestHost(new Headers({ host: "localhost:3000", "x-forwarded-host": "acme.localhost:3000" }))).toBe("acme.localhost:3000");
    expect(requestHost(new Headers({ host: "acme.chatnow.help" }))).toBe("acme.chatnow.help");
  });
});

describe("workspaceOrigin", () => {
  it("is the subdomain of the app's address, or the preview's own address", () => {
    expect(workspaceOrigin("acme", production)).toBe("https://acme.chatnow.help");
    expect(workspaceOrigin("acme", local)).toBe("http://acme.localhost:3000");
    expect(workspaceOrigin("acme", preview)).toBe("https://helpdesk-git-feat-m1.vercel.app");
  });
});
