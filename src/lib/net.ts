import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

/** True for loopback, private, link-local (incl. cloud metadata) and other non-public addresses. */
export const isPrivateIp = (ip: string): boolean => {
  const address = ip.toLowerCase();
  if (
    address === "::1" ||
    address === "::" ||
    /^f[cd]/.test(address) ||
    address.startsWith("fe80")
  )
    return true;

  const mapped = address.startsWith("::ffff:") ? address.slice(7) : address;
  const parts = mapped.split(".").map(Number);
  if (parts.length !== 4 || parts.some(Number.isNaN)) return false;
  const [a, b] = parts;
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224
  );
};

/** Operators can allow calls to internal services by setting ALLOW_PRIVATE_NETWORK=true. */
const privateNetworkAllowed = () =>
  process.env.ALLOW_PRIVATE_NETWORK === "true";

/**
 * Refuse hostnames that resolve to private or internal addresses. Without this, anyone who can edit a
 * workflow could use the server to reach databases, admin panels and cloud metadata services.
 */
export async function assertPublicHost(hostname: string): Promise<void> {
  if (privateNetworkAllowed()) return;

  const host = hostname.replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".internal") ||
    host.endsWith(".local")
  ) {
    throw new Error(blockedMessage(host));
  }

  let addresses: string[];
  try {
    addresses = isIP(host)
      ? [host]
      : (await lookup(host, { all: true })).map((a) => a.address);
  } catch {
    throw new Error(`The host "${host}" could not be resolved.`);
  }
  if (!addresses.length || addresses.some(isPrivateIp))
    throw new Error(blockedMessage(host));
}

const blockedMessage = (host: string) =>
  `Requests to "${host}" are blocked because it is on a private network. Set ALLOW_PRIVATE_NETWORK=true to allow this.`;
