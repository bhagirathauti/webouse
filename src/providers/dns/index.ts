import dns from "node:dns/promises";
import type { DnsResolver } from "@/providers/contracts";

export class NodeDnsResolver implements DnsResolver {
  readonly name = "node" as const;

  async lookupTxt(hostname: string): Promise<string[]> {
    try {
      const records = await dns.resolveTxt(hostname);
      return records.map((chunks) => chunks.join(""));
    } catch {
      return [];
    }
  }

  async lookupRouting(hostname: string): Promise<{ cnameRecords: string[]; aRecords: string[] }> {
    let cnameRecords: string[] = [];
    let aRecords: string[] = [];
    try {
      cnameRecords = await dns.resolveCname(hostname);
    } catch {
      cnameRecords = [];
    }
    try {
      aRecords = await dns.resolve4(hostname);
    } catch {
      aRecords = [];
    }
    return { cnameRecords, aRecords };
  }
}

export interface FixtureDnsEntry {
  txt?: string[];
  cname?: string[];
  a?: string[];
}

export class FixtureDnsResolver implements DnsResolver {
  readonly name = "fixture" as const;
  private readonly records: Map<string, FixtureDnsEntry>;

  constructor(initial?: Record<string, FixtureDnsEntry>) {
    this.records = new Map();
    if (initial) {
      for (const [host, entry] of Object.entries(initial)) {
        this.records.set(host.toLowerCase(), entry);
      }
    }
  }

  setRecord(hostname: string, entry: FixtureDnsEntry): void {
    this.records.set(hostname.toLowerCase(), entry);
  }

  clear(): void {
    this.records.clear();
  }

  async lookupTxt(hostname: string): Promise<string[]> {
    return [...(this.records.get(hostname.toLowerCase())?.txt ?? [])];
  }

  async lookupRouting(hostname: string): Promise<{ cnameRecords: string[]; aRecords: string[] }> {
    const entry = this.records.get(hostname.toLowerCase());
    return {
      cnameRecords: [...(entry?.cname ?? [])],
      aRecords: [...(entry?.a ?? [])],
    };
  }
}
