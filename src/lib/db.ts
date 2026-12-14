import { execFileSync } from "node:child_process";
import { PrismaClient } from "@/generated/prisma";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/** Resolve an A record without depending on Node's removed dns.lookupSync. */
function resolveIpv4(hostname: string): string | undefined {
  try {
    const out = execFileSync("getent", ["ahostsv4", hostname], {
      encoding: "utf8",
      timeout: 5000,
    });
    const match = out.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/);
    return match?.[1];
  } catch {
    try {
      const out = execFileSync("dig", ["+short", "A", hostname], {
        encoding: "utf8",
        timeout: 5000,
      });
      return out
        .split("\n")
        .map((line) => line.trim())
        .find((line) => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(line));
    } catch {
      return undefined;
    }
  }
}

/**
 * Prisma’s engine uses libpq (not Node DNS). On dual-stack hosts that advertise
 * unreachable AAAA records, that shows up as "Can't reach database server".
 * Pin Neon to an IPv4 `hostaddr` while keeping `host` for TLS/SNI.
 */
function pinNeonIpv4(url: URL) {
  if (!url.hostname.includes("neon.tech")) return;
  if (url.searchParams.has("hostaddr")) return;
  const address = resolveIpv4(url.hostname);
  if (address) url.searchParams.set("hostaddr", address);
}

/**
 * Tune DATABASE_URL for Next.js + Neon pooler (or local Postgres).
 */
function datasourceUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return raw;
  }

  const host = url.hostname;
  const isNeon = host.includes("neon.tech");
  const isPooler =
    host.includes("-pooler") || url.searchParams.get("pgbouncer") === "true";

  // Breaks Prisma/libpq with Neon for many setups.
  if (url.searchParams.get("channel_binding") === "require") {
    url.searchParams.delete("channel_binding");
  }

  if (!url.searchParams.has("sslmode") && isNeon) {
    url.searchParams.set("sslmode", "require");
  }

  if (isNeon && isPooler && !url.searchParams.has("pgbouncer")) {
    url.searchParams.set("pgbouncer", "true");
  }

  pinNeonIpv4(url);

  if (!url.searchParams.has("connection_limit")) {
    url.searchParams.set(
      "connection_limit",
      isNeon ? "5" : process.env.NODE_ENV === "production" ? "10" : "15",
    );
  }
  if (!url.searchParams.has("pool_timeout")) {
    url.searchParams.set("pool_timeout", "20");
  }
  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", "15");
  }

  return url.toString();
}

const createPrismaClient = () =>
  new PrismaClient({
    datasources: {
      db: {
        url: datasourceUrl(process.env.DATABASE_URL ?? ""),
      },
    },
    log:
      process.env.NODE_ENV === "development" && process.env.PRISMA_LOG === "1"
        ? ["warn", "error"]
        : ["error"],
  });

const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

export default prisma;
