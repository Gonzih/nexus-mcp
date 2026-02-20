import { describe, it, expect } from "vitest";
import crypto from "crypto";
import { decryptPrivateKey } from "../src/identity.js";

describe("identity — decryptPrivateKey", () => {
  const encryptionKey = crypto.randomBytes(32).toString("hex");

  function encrypt(plaintext: string): {
    encrypted: string;
    iv: string;
    tag: string;
  } {
    const key = Buffer.from(encryptionKey, "hex");
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, {
      authTagLength: 16,
    });
    let encrypted = cipher.update(plaintext, "utf8", "base64");
    encrypted += cipher.final("base64");
    return {
      encrypted,
      iv: iv.toString("hex"),
      tag: cipher.getAuthTag().toString("hex"),
    };
  }

  it("decrypts a private key PEM", () => {
    const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
      publicKeyEncoding: { type: "spki", format: "pem" },
      privateKeyEncoding: { type: "pkcs8", format: "pem" },
    });

    const enc = encrypt(privateKey);
    const decrypted = decryptPrivateKey(
      enc.encrypted,
      enc.iv,
      enc.tag,
      encryptionKey,
    );

    expect(decrypted).toBe(privateKey);
  });

  it("decrypts arbitrary text", () => {
    const text = "hello world test 123";
    const enc = encrypt(text);
    const decrypted = decryptPrivateKey(
      enc.encrypted,
      enc.iv,
      enc.tag,
      encryptionKey,
    );

    expect(decrypted).toBe(text);
  });

  it("throws on wrong key", () => {
    const enc = encrypt("secret");
    const wrongKey = crypto.randomBytes(32).toString("hex");

    expect(() =>
      decryptPrivateKey(enc.encrypted, enc.iv, enc.tag, wrongKey),
    ).toThrow();
  });

  it("throws on tampered ciphertext", () => {
    const enc = encrypt("secret");
    const tampered = "AAAA" + enc.encrypted.slice(4);

    expect(() =>
      decryptPrivateKey(tampered, enc.iv, enc.tag, encryptionKey),
    ).toThrow();
  });
});
