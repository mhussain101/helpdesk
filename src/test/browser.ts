// For tests of sign-in: a browser at a workspace's subdomain, which keeps the cookies it is given and sends them back. Any number of
// Better Auth's setups can share one, as the staff logins and the customers' do (ADR 0015).
export type TestBrowser = {
  /** What its next request sends. */
  headers(): Headers;
  /** This setup, as this browser reaches it: it keeps the cookies of each answer. */
  at<A extends { api: object }>(auth: A): A;
  cookieNames(): string[];
};

type Answer = { headers: Headers; response: unknown };

export function testBrowser(userAgent = "Test browser"): TestBrowser {
  const jar = new Map<string, string>();
  const keep = (cookie: string) => {
    const [pair, ...attributes] = cookie.split("; ");
    const [name, value] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
    if (attributes.some((attribute) => attribute.toLowerCase() === "max-age=0")) jar.delete(name);
    else jar.set(name, value);
  };
  return {
    headers: () => new Headers({ "user-agent": userAgent, cookie: [...jar].map(([name, value]) => `${name}=${value}`).join("; ") }),
    cookieNames: () => [...jar.keys()],
    at(auth) {
      const api = new Proxy(auth.api, {
        get: (endpoints, name) => async (input: object) => {
          const call = Reflect.get(endpoints, name) as (input: object) => Promise<Answer>;
          const { headers, response } = await call({ ...input, returnHeaders: true });
          for (const cookie of headers.getSetCookie()) keep(cookie);
          return response;
        },
      });
      return { ...auth, api };
    },
  };
}
