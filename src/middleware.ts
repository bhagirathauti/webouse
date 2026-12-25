import { NextResponse, type NextRequest } from "next/server";
import { classifyIncomingHost } from "@/lib/validation/host-classifier";
import { LOCALES } from "@/lib/validation";

const PUBLIC_ASSET_PREFIXES = ["/_next/", "/favicon.ico", "/robots.txt", "/sitemap.xml"];

export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const internalKey = process.env.INTERNAL_TLS_AUTH_SECRET || "";

  // Never allow direct external access to internal tenant render route segment (T05).
  // Allow ONLY internal rewrites stamped with our server-side secret header.
  if (pathname === "/site-render" || pathname.startsWith("/site-render/")) {
    const provided = req.headers.get("x-niventra-internal-rewrite") || "";
    if (!internalKey || provided !== internalKey) {
      return new NextResponse("Not Found", {
        status: 404,
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      });
    }
    return NextResponse.next();
  }

  // Always pass Next internals untouched
  if (pathname.startsWith("/_next/") || pathname === "/favicon.ico") {
    return NextResponse.next();
  }

  const appUrl = process.env.APP_URL || "http://app.localhost:3000";
  const publicBaseDomain = process.env.PUBLIC_BASE_DOMAIN || "localhost";
  const trustedProxy = process.env.TRUSTED_PROXY === "true";

  // Trust forwarded host ONLY when behind our configured trusted proxy (Caddy)
  const rawHost = trustedProxy
    ? req.headers.get("x-forwarded-host") || req.headers.get("host")
    : req.headers.get("host");

  const classified = classifyIncomingHost(rawHost, appUrl, publicBaseDomain);

  if (classified.kind === "invalid") {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  // Central app & APIs
  if (classified.kind === "central_app") {
    const requestHeaders = new Headers(req.headers);
    requestHeaders.set("x-niventra-host", classified.hostname);
    requestHeaders.set("x-niventra-surface", "central");
    return NextResponse.next({
      request: { headers: requestHeaders },
    });
  }

  // Reserved platform subdomain (e.g. admin.*, api.*, internal.*) not matching APP_URL
  if (classified.kind === "reserved") {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  // Tenant website surface
  const tenantHost = classified.hostname;

  // Allow ONLY specific public APIs on tenant hosts (site abuse report & health & public media)
  if (pathname.startsWith("/api/")) {
    if (
      pathname === "/api/site-abuse" ||
      pathname === "/api/health/live" ||
      pathname.startsWith("/api/media/public/")
    ) {
      const requestHeaders = new Headers(req.headers);
      requestHeaders.set("x-niventra-host", tenantHost);
      requestHeaders.set("x-niventra-surface", "tenant");
      return NextResponse.next({ request: { headers: requestHeaders } });
    }
    // Block dashboard/auth/platform/internal APIs on tenant domains
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Not found" } },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Block central-only UI paths on tenant domains
  if (
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/platform") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/signup") ||
    pathname.startsWith("/verify-email") ||
    pathname.startsWith("/forgot-password") ||
    pathname.startsWith("/reset-password")
  ) {
    return new NextResponse("Not Found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  const requestHeaders = new Headers(req.headers);
  // Overwrite host header internally so downstream cannot be spoofed
  requestHeaders.set("x-niventra-host", tenantHost);
  requestHeaders.set("x-niventra-surface", "tenant");
  if (internalKey) {
    requestHeaders.set("x-niventra-internal-rewrite", internalKey);
  }

  // Always preserve incoming Host on rewrite URL to avoid Next.js self-proxy mismatch
  const incomingHostWithPort = req.headers.get("host");
  const buildRewriteUrl = (targetPathname: string) => {
    const url = req.nextUrl.clone();
    if (incomingHostWithPort) {
      url.host = incomingHostWithPort;
    }
    url.pathname = targetPathname;
    url.search = search;
    return url;
  };

  // Rewrite robots.txt & sitemap.xml to tenant-scoped handlers
  if (pathname === "/robots.txt" || pathname === "/sitemap.xml") {
    return NextResponse.rewrite(
      buildRewriteUrl(`/site-render/${encodeURIComponent(tenantHost)}${pathname}`),
      { request: { headers: requestHeaders } }
    );
  }

  // Preserve preview route cleanly under tenant host
  if (pathname.startsWith("/preview/")) {
    return NextResponse.rewrite(
      buildRewriteUrl(`/site-render/${encodeURIComponent(tenantHost)}${pathname}`),
      { request: { headers: requestHeaders } }
    );
  }

  // Skip other static asset paths
  if (PUBLIC_ASSET_PREFIXES.some((p) => pathname.startsWith(p))) {
    return NextResponse.next({ request: { headers: requestHeaders } });
  }

  // Ensure explicit locale segment on tenant websites (/en, /mr, /hi)
  const segments = pathname.split("/").filter(Boolean);
  const firstSegment = segments[0];
  const hasLocale = firstSegment && (LOCALES as readonly string[]).includes(firstSegment);

  if (!hasLocale) {
    const rest = pathname === "/" ? "" : pathname;
    return NextResponse.rewrite(
      buildRewriteUrl(`/site-render/${encodeURIComponent(tenantHost)}/default${rest}`),
      { request: { headers: requestHeaders } }
    );
  }

  return NextResponse.rewrite(
    buildRewriteUrl(`/site-render/${encodeURIComponent(tenantHost)}${pathname}`),
    { request: { headers: requestHeaders } }
  );
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
