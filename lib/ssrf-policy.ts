import { BlockList, isIP } from "node:net";

const blockedV4 = new BlockList();
[
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
].forEach(([address, prefix]) => blockedV4.addSubnet(address as string, prefix as number, "ipv4"));

const blockedV6 = new BlockList();
[
  ["::", 128], ["::1", 128], ["::ffff:0:0", 96], ["64:ff9b::", 96], ["64:ff9b:1::", 48],
  ["100::", 64], ["2001::", 23], ["2001:db8::", 32], ["2002::", 16],
  ["3fff::", 20], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8],
].forEach(([address, prefix]) => blockedV6.addSubnet(address as string, prefix as number, "ipv6"));

const blockedHostSuffixes = [".localhost", ".local", ".internal", ".home", ".lan", ".arpa"];
const blockedHostnames = new Set(["localhost", "metadata", "metadata.google.internal", "metadata.google"]);

export function isPublicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blockedV4.check(address, "ipv4");
  if (family !== 6) return false;
  const firstWord = Number.parseInt(address.split(":").find(Boolean) ?? "0", 16);
  return firstWord >= 0x2000 && firstWord <= 0x3fff && !blockedV6.check(address, "ipv6");
}

export function isBlockedHostname(hostname: string) {
  const normalized = hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "").toLowerCase();
  return !normalized ||
    blockedHostnames.has(normalized) ||
    blockedHostSuffixes.some((suffix) => normalized.endsWith(suffix)) ||
    (!isIP(normalized) && !normalized.includes("."));
}
