import { describe, expect, it } from "vitest";
import { authRedirect, isProtectedPath, isServerActionRequest } from "./routes";

describe("authRedirect()", () => {
  it.each(["/patterns", "/patterns/abc", "/patterns/abc/x"])(
    "sends a signed-out visitor on %s to /",
    (path) => {
      expect(authRedirect(path, false)).toBe("/");
    },
  );

  it("sends a signed-in user on / to /patterns", () => {
    expect(authRedirect("/", true)).toBe("/patterns");
  });

  it.each([
    ["/", false],
    ["/v/tok", false],
    ["/v/tok", true],
    ["/auth/callback", false],
    ["/auth/callback", true],
    ["/patternsX", false],
    ["/patterns", true],
    ["/patterns/abc", true],
  ] as const)("lets %s (signed in: %s) through", (path, hasUser) => {
    expect(authRedirect(path, hasUser)).toBeNull();
  });
});

describe("isProtectedPath()", () => {
  it.each(["/patterns", "/patterns/", "/patterns/abc"])("protects %s", (path) => {
    expect(isProtectedPath(path)).toBe(true);
  });

  it.each(["/", "/patternsX", "/v/patterns", "/auth/signout"])(
    "does not protect %s",
    (path) => {
      expect(isProtectedPath(path)).toBe(false);
    },
  );
});

describe("isServerActionRequest()", () => {
  it("is true for a POST that carries the next-action header", () => {
    expect(isServerActionRequest("POST", new Headers({ "next-action": "abc" }))).toBe(true);
  });

  it.each([
    ["GET", { "next-action": "abc" }],
    ["POST", {}],
    ["GET", {}],
  ] as const)("is false for %s with headers %o", (method, headers) => {
    expect(isServerActionRequest(method, new Headers(headers))).toBe(false);
  });
});
