import type { NextRequest } from "next/server";
import { authRedirect, isServerActionRequest } from "@/lib/auth/routes";
import { redirectWithSession, updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const { response, hasUser } = await updateSession(request);
  if (isServerActionRequest(request.method, request.headers)) return response;
  const target = authRedirect(request.nextUrl.pathname, hasUser);
  return target ? redirectWithSession(request, response, target) : response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
