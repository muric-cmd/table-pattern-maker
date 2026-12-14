export type AuthRedirect = "/" | "/patterns" | null;

export function isProtectedPath(pathname: string): boolean {
  return pathname === "/patterns" || pathname.startsWith("/patterns/");
}

// FR-02: signed-out visitors can't reach /patterns*; signed-in users skip the landing page.
export function authRedirect(pathname: string, hasUser: boolean): AuthRedirect {
  if (!hasUser && isProtectedPath(pathname)) return "/";
  if (hasUser && pathname === "/") return "/patterns";
  return null;
}
