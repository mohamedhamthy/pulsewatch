import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { getMonitorHeadersKey } from "./env";

function encryptionKey() {
  return createHmac("sha256", getMonitorHeadersKey()).update("pulsewatch-monitor-headers-v1").digest();
}

export function encryptMonitorHeaders(headers: Record<string, string>) {
  if (!Object.keys(headers).length) return null;
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(headers), "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${ciphertext.toString("base64url")}`;
}

export function decryptMonitorHeaders(value: string | null) {
  if (!value) return {};
  const [version, ivPart, tagPart, ciphertextPart] = value.split(":");
  if (version !== "v1" || !ivPart || !tagPart || !ciphertextPart) throw new Error("Stored monitor headers have an unsupported format.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const parsed: unknown = JSON.parse(plaintext);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Stored monitor headers are invalid.");
  return parsed as Record<string, string>;
}
