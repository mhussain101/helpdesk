// For tests: customers who sign up, sign in and forget their password at one workspace, through the customer logins module's interface.
import type { WorkspaceDb } from "@/db/workspaces";
import { createCustomerAuth } from "@/features/customer-logins/auth";
import { emailSignUpLink, openSignUpLink, signedInCustomer, signIn, signUp } from "@/features/customer-logins/customer-logins";
import { requestPasswordReset, resetLinkWorks, resetPassword } from "@/features/customer-logins/password-reset";
import { STAND_IN_PASS } from "@/features/web-form/bot-check";
import { fixedLeakedPasswords } from "@/lib/leaked-passwords";
import { testBrowser, type TestBrowser } from "./browser";
import { testSender } from "./customer-emails";

export const CUSTOMER_PASSWORD = "correct-horse-1";

/** mails: what these customers were emailed. */
export function testCustomerLogins(db: WorkspaceDb) {
  const auth = createCustomerAuth(db, { nextjs: false });
  const by = testSender(db);
  const leakedPasswords = fixedLeakedPasswords([]);
  const newestToken = () => new URL(by.mails.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get("token")!;
  const visit = (browser: TestBrowser) => ({ db, auth: browser.at(auth), headers: browser.headers() });
  const signInAt = (browser: TestBrowser, email: string, password = CUSTOMER_PASSWORD) => signIn(visit(browser), { email, password });
  const openLink = (token: string) => openSignUpLink({ db, auth }, { token });
  return {
    auth,
    mails: by.mails,
    signIn: signInAt,
    openLink,
    /** Signs up as Tom Baker and opens the emailed link, whose token it returns. Nobody is signed in. */
    async withLogin(email: string): Promise<string> {
      const asked = await signUp(
        { db, leakedPasswords, botCheck: async () => "passed", ip: null },
        { firstName: "Tom", surname: "Baker", email, password: CUSTOMER_PASSWORD, botCheck: STAND_IN_PASS },
      );
      if (!asked.ok) throw new Error(`Refused: ${JSON.stringify(asked)}`);
      await emailSignUpLink(by, asked.signUpId);
      const token = newestToken();
      const opened = await openLink(token);
      if (opened.outcome !== "confirmed") throw new Error(`The link made no login: ${opened.outcome}`);
      return token;
    },
    /** A new browser that is signed in. */
    async signedIn(email: string): Promise<TestBrowser> {
      const browser = testBrowser();
      const { ok } = await signInAt(browser, email);
      if (!ok) throw new Error(`${email} couldn't sign in`);
      return browser;
    },
    /** Who is signed in in this browser, or null. */
    whoIsIn: (browser: TestBrowser) => signedInCustomer(visit(browser)),
    /** Asks for a link to choose a new password, and returns its token. */
    async resetLink(email: string): Promise<string> {
      await requestPasswordReset({ by, auth }, { email });
      return newestToken();
    },
    resetLinkWorks: (token: string) => resetLinkWorks({ auth }, token),
    reset: (token: string) => resetPassword({ db, auth, leakedPasswords }, { token, password: "brand-new-horse-2" }),
  };
}
