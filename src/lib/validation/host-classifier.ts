import { extractHostWithoutPort, RESERVED_SUBDOMAINS } from "@/lib/validation";

export function getCentralAppHostname(appUrl: string): string {
  return new URL(appUrl).hostname.toLowerCase();
}

export function classifyIncomingHost(
  rawHostHeader: string | null | undefined,
  appUrl: string,
  publicBaseDomain: string
):
  | { kind: "invalid" }
  | { kind: "central_app"; hostname: string }
  | { kind: "reserved"; hostname: string }
  | { kind: "tenant_candidate"; hostname: string } {
  const host = extractHostWithoutPort(rawHostHeader);
  if (!host) return { kind: "invalid" };

  const centralHost = getCentralAppHostname(appUrl);
  const baseDomain = publicBaseDomain.trim().toLowerCase();

  if (host === centralHost) {
    return { kind: "central_app", hostname: host };
  }

  // In local development, also allow bare `localhost` or `127.0.0.1` to hit the central app
  const isLocalBase = baseDomain === "localhost" || baseDomain.endsWith(".localhost");
  if (isLocalBase && (host === "localhost" || host === "127.0.0.1")) {
    return { kind: "central_app", hostname: host };
  }

  // Reserved platform subdomains under PUBLIC_BASE_DOMAIN
  const suffix = `.${baseDomain}`;
  if (host.endsWith(suffix)) {
    const sub = host.slice(0, -suffix.length);
    if (sub && !sub.includes(".") && RESERVED_SUBDOMAINS.has(sub)) {
      return { kind: "reserved", hostname: host };
    }
  }

  return { kind: "tenant_candidate", hostname: host };
}
