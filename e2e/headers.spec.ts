import { expect, test } from "@playwright/test";

// Every response carries the security headers from next.config.ts. Only an HTTP request is needed.
test.describe("security headers", () => {
  for (const path of ["/", "/cis", "/guide?m=basics", "/favicon.ico", "/no-such-page"]) {
    test(`are sent with ${path}`, async ({ request }) => {
      const res = await request.get(path);
      const h = res.headers();
      expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
      expect(h["x-frame-options"]).toBe("DENY");
      expect(h["x-content-type-options"]).toBe("nosniff");
      expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
      expect(h["permissions-policy"]).toContain("camera=()");
    });
  }
});
