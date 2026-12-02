import assert from "node:assert/strict";
import test from "node:test";
import { isBlockedHostname, isPublicAddress } from "../lib/ssrf-policy";
import { validateMonitorTarget, MonitorTargetError } from "../lib/monitor-checker";

test("blocks reserved, loopback, private, link-local, and mapped IP ranges", () => {
  for (const address of [
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254",
    "172.20.1.1", "192.168.1.1", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::", "::1", "fc00::1", "fe80::1", "ff02::1", "::ffff:127.0.0.1",
  ]) {
    assert.equal(isPublicAddress(address), false, `${address} must be blocked`);
  }
});

test("allows public IPv4 and global-unicast IPv6 addresses", () => {
  assert.equal(isPublicAddress("8.8.8.8"), true);
  assert.equal(isPublicAddress("1.1.1.1"), true);
  assert.equal(isPublicAddress("2001:4860:4860::8888"), true);
});

test("blocks local, metadata, and single-label hostnames", () => {
  for (const hostname of ["localhost", "localhost.", "metadata.google.internal", "service.internal", "printer"]) {
    assert.equal(isBlockedHostname(hostname), true, `${hostname} must be blocked`);
  }
  assert.equal(isBlockedHostname("example.com"), false);
});

test("monitor destination validation rejects private literals and non-HTTP protocols", async () => {
  await assert.rejects(
    validateMonitorTarget("http://127.0.0.1"),
    (error: unknown) => error instanceof MonitorTargetError && error.code === "PRIVATE_ADDRESS",
  );
  await assert.rejects(
    validateMonitorTarget("http://169.254.169.254/latest/meta-data"),
    (error: unknown) => error instanceof MonitorTargetError && error.code === "PRIVATE_ADDRESS",
  );
  await assert.rejects(
    validateMonitorTarget("file:///etc/passwd"),
    (error: unknown) => error instanceof MonitorTargetError && error.code === "UNSUPPORTED_PROTOCOL",
  );
});
