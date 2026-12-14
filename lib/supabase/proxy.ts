import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseEnv } from "./env";

type SessionResult = { response: NextResponse; hasUser: boolean };

// Refreshes the auth cookies and reports whether the request has a valid session.
// Optimistic only: server code still authorizes with requireUser() (getUser()).
export async function updateSession(request: NextRequest): Promise<SessionResult> {
  const { url, publishableKey } = supabaseEnv();
  let response = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers)) {
          response.headers.set(key, value);
        }
      },
    },
  });

  // Nothing may run between creating the client and getClaims().
  const { data } = await supabase.auth.getClaims();

  return { response, hasUser: Boolean(data?.claims?.sub) };
}

// Builds a redirect that keeps every cookie and no-cache header the refresh wrote.
export function redirectWithSession(
  request: NextRequest,
  session: NextResponse,
  pathname: string,
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = pathname;
  url.search = "";
  const redirect = NextResponse.redirect(url);
  for (const cookie of session.cookies.getAll()) {
    redirect.cookies.set(cookie);
  }
  for (const key of ["cache-control", "expires", "pragma"]) {
    const value = session.headers.get(key);
    if (value) redirect.headers.set(key, value);
  }
  return redirect;
}
