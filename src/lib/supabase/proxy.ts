import "server-only";

import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";
import { workspaceAdminConfig, workspaceCoachConfig, workspaceParentConfig, workspaceCookies } from "./local-admin-config";

export async function updateSession(request: NextRequest) {
  const isAdmin = request.nextUrl.pathname.startsWith("/admin");
  const isParent = request.nextUrl.pathname.startsWith("/parent");
  const isCoach = request.nextUrl.pathname === "/coach" || request.nextUrl.pathname.startsWith("/coach/");
  const workspace = isAdmin ? "admin" : isParent ? "parent" : isCoach ? "coach" : null;
  const config = workspace === "admin" ? workspaceAdminConfig() : workspace === "parent" ? workspaceParentConfig()
    : workspace === "coach" ? workspaceCoachConfig() : getSupabaseConfig();
  if (request.nextUrl.pathname === "/parent/auth/callback") return NextResponse.next({ request });
  if (!config) {
    const response = NextResponse.next({ request });
    if (workspace) response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.publishableKey, {
    cookieOptions: workspace ? workspaceCookies(workspace) : { sameSite: "lax", secure: process.env.NODE_ENV === "production" },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });

  await supabase.auth.getClaims();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
