import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { buildSignedEnvelope } from "../src/signing.js";
import type { LocalIdentity } from "../src/types.js";
import type { Config } from "../src/config.js";

// Generate a real Ed25519 key pair for testing
function makeTestIdentity(encryptionKeyHex: string): LocalIdentity {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  // Encrypt private key
  const key = Buffer.from(encryptionKeyHex, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: 16,
  });
  let encrypted = cipher.update(privateKey, "utf8", "base64");
  encrypted += cipher.final("base64");
  const tag = cipher.getAuthTag();

  return {
    id: "mcp_test123",
    identityId: "id_test_abc",
    name: "test-agent",
    kid: "kid_test",
    publicKeyPem: publicKey,
    encryptedPrivateKey: encrypted,
    iv: iv.toString("hex"),
    tag: tag.toString("hex"),
    bearerToken: "mcp_tk_testtoken",
    createdAt: "2026-01-01T00:00:00.000Z",
    lastActiveAt: "2026-01-01T00:00:00.000Z",
  };
}

const encryptionKey = crypto.randomBytes(32).toString("hex");

const testConfig: Config = {
  port: 8089,
  databaseUrl: "postgres://test@localhost/test",
  idServiceUrl: "http://localhost:8080",
  shepherdServiceUrl: "http://localhost:8084",
  shadowServiceUrl: "http://localhost:8085",
  soullogServiceUrl: "http://localhost:8086",
  encryptionKey,
};

describe("signing", () => {
  it("builds a signed envelope with all required fields", () => {
    const identity = makeTestIdentity(encryptionKey);
    const envelope = buildSignedEnvelope(identity, testConfig, {
      amount: 100,
    });

    expect(envelope).toHaveProperty("payload");
    expect(envelope).toHaveProperty("signature");
    expect(envelope).toHaveProperty("kid");
    expect(envelope).toHaveProperty("timestamp");
    expect(envelope).toHaveProperty("nonce");
  });

  it("uses the identity's kid", () => {
    const identity = makeTestIdentity(encryptionKey);
    const envelope = buildSignedEnvelope(identity, testConfig, "test");

    expect(envelope.kid).toBe("kid_test");
  });

  it("preserves the payload", () => {
    const identity = makeTestIdentity(encryptionKey);
    const payload = { foo: "bar", num: 42 };
    const envelope = buildSignedEnvelope(identity, testConfig, payload);

    expect(envelope.payload).toEqual(payload);
  });

  it("produces valid Ed25519 signature", () => {
    const identity = makeTestIdentity(encryptionKey);
    const payload = { test: true };
    const envelope = buildSignedEnvelope(identity, testConfig, payload);

    // Verify the signature
    const payloadStr = JSON.stringify(payload);
    const signData = `${payloadStr}|${envelope.timestamp}|${envelope.nonce}`;
    const isValid = crypto.verify(
      null,
      Buffer.from(signData),
      identity.publicKeyPem,
      Buffer.from(envelope.signature, "base64"),
    );

    expect(isValid).toBe(true);
  });

  it("produces unique nonces per call", () => {
    const identity = makeTestIdentity(encryptionKey);
    const e1 = buildSignedEnvelope(identity, testConfig, "a");
    const e2 = buildSignedEnvelope(identity, testConfig, "a");

    expect(e1.nonce).not.toBe(e2.nonce);
  });

  it("signs string payloads directly", () => {
    const identity = makeTestIdentity(encryptionKey);
    const envelope = buildSignedEnvelope(
      identity,
      testConfig,
      "plain string",
    );

    const signData = `plain string|${envelope.timestamp}|${envelope.nonce}`;
    const isValid = crypto.verify(
      null,
      Buffer.from(signData),
      identity.publicKeyPem,
      Buffer.from(envelope.signature, "base64"),
    );

    expect(isValid).toBe(true);
  });
});
