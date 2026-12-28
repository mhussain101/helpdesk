import { describe, expect, it } from "vitest";
import { type ChangedFile, riskOf } from "./risk.mts";

const changed = (path: string, patch = "@@ -1 +1 @@\n-a\n+b"): ChangedFile => ({ path, patch, changes: 2 });

describe("riskOf", () => {
  it.each([
    "src/components/composer.tsx",
    "src/features/tickets/labels.ts",
    "src/app/inbox/page.tsx",
    "e2e/tickets.spec.ts",
    "docs/test-scripts/087-reply.md",
    "docs/ROADMAP.md",
    "docs/decisions.md",
  ])("calls %s low", (path) => {
    expect(riskOf([changed(path)])).toEqual({ level: "low", reasons: [] });
  });

  it.each([
    ["Database", "src/db/schema.ts"],
    ["Database", "drizzle-workspace/0026_files_on_emails.sql"],
    ["Database", "drizzle/meta/_journal.json"],
    ["Sign-in", "src/features/auth/sign-in.ts"],
    ["Sign-in", "src/app/sign-in/page.tsx"],
    ["Sign-in", "src/app/api/auth/[...all]/route.ts"],
    ["Sign-in", "src/lib/auth.ts"],
    ["Workspace separation", "src/features/workspaces/require-workspace.ts"],
    ["Workspace separation", "src/proxy.ts"],
    ["Deletion", "src/components/deleted-ticket.tsx"],
    ["Deletion", "src/app/api/cron/daily-cleanup/route.ts"],
    ["Money", "src/features/billing/plans.ts"],
    ["Privacy", "src/features/files/files.ts"],
    ["CI and scripts", ".github/workflows/ci.yml"],
    ["CI and scripts", "scripts/batch/risk.mts"],
    ["Permissions and settings", ".claude/settings.json"],
    ["Permissions and settings", ".env.example"],
    ["Dependencies", "package.json"],
    ["Dependencies", "package-lock.json"],
    ["The rules themselves", "CLAUDE.md"],
    ["The rules themselves", "docs/requirements/tickets.md"],
    ["The rules themselves", "docs/adr/0013-risk-levels-and-batches-that-run-themselves.md"],
    ["The rules themselves", "docs/HOW-WE-WORK.md"],
    ["The rules themselves", "docs/DESIGN.md"],
    ["Setup to do", "docs/runbooks/195-amazon-files.md"],
  ])("calls it high for %s: %s", (reason, path) => {
    const { level, reasons } = riskOf([changed("src/components/composer.tsx"), changed(path)]);
    expect(level).toBe("high");
    expect(reasons).toContain(`${reason}: ${path}`);
  });

  it("looks at where a moved file came from", () => {
    expect(riskOf([{ ...changed("src/lib/moved.ts"), previousPath: "src/features/auth/sign-in.ts" }]).level).toBe("high");
  });

  it("sees data being deleted in any app file, not in its tests", () => {
    const patch = "@@ -1 +1,2 @@\n+  await db.delete(ticket).where(eq(ticket.id, id));";
    expect(riskOf([changed("src/features/tickets/tickets.ts", patch)]).reasons).toEqual(["Deletion: src/features/tickets/tickets.ts"]);
    expect(riskOf([changed("src/features/tickets/tickets.test.ts", patch)]).level).toBe("low");
  });

  it("sees a page losing its workspace check", () => {
    const patch = "@@ -1 +1 @@\n-  const workspace = await requireWorkspace();\n+  const workspace = everyone;";
    expect(riskOf([changed("src/app/inbox/page.tsx", patch)]).reasons[0]).toMatch(/^Workspace separation/);
  });

  it("sees a new setting, which somebody has to set", () => {
    expect(riskOf([changed("src/lib/phone.ts", "@@ -1 +1 @@\n+const key = process.env.PHONE_KEY;")]).reasons[0]).toMatch(/^Setup to do/);
  });

  it("calls what it can't see high", () => {
    expect(riskOf([]).level).toBe("high");
    expect(riskOf([{ path: "src/components/icon.tsx", changes: 9000 }]).level).toBe("high");
    expect(riskOf(Array.from({ length: 3000 }, (_, i) => changed(`docs/test-scripts/${i}.md`))).level).toBe("high");
  });

  it("names each reason once, with how many files", () => {
    expect(riskOf([changed("src/db/a.ts"), changed("src/db/b.ts"), changed("src/db/c.ts")]).reasons).toEqual(["Database: src/db/a.ts and 2 more"]);
  });
});
