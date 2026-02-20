import { describe, it, expect, vi, beforeEach } from "vitest";
import crypto from "crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { registerIdentityTools } from "../../src/tools/identity.js";
import type { Config } from "../../src/config.js";
import type { LocalIdentity } from "../../src/types.js";

// Generate test identity with real keys
function makeTestIdentity(encKeyHex: string): LocalIdentity {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  const key = Buffer.from(encKeyHex, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, { authTagLength: 16 });
  let encrypted = cipher.update(privateKey, "utf8", "base64");
  encrypted += cipher.final("base64");
  const tag = cipher.getAuthTag();

  return {
    id: "mcp_test",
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

const encKey = crypto.randomBytes(32).toString("hex");
const config: Config = {
  port: 8089,
  databaseUrl: "postgres://test@localhost/test",
  idServiceUrl: "http://localhost:8080",
  shepherdServiceUrl: "http://localhost:8084",
  shadowServiceUrl: "http://localhost:8085",
  soullogServiceUrl: "http://localhost:8086",
  encryptionKey: encKey,
};

describe("identity tools", () => {
  let client: Client;
  let identity: LocalIdentity;

  beforeEach(async () => {
    vi.restoreAllMocks();
    identity = makeTestIdentity(encKey);

    const server = new McpServer({ name: "test", version: "0.1.0" });
    registerIdentityTools(server, config, () => identity);

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);

    client = new Client({ name: "test-client", version: "0.1.0" });
    await client.connect(clientTransport);
  });

  it("amai_whoami returns identity info", async () => {
    const result = await client.callTool({ name: "amai_whoami", arguments: {} });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);

    expect(data.id).toBe("mcp_test");
    expect(data.identityId).toBe("id_test_abc");
    expect(data.name).toBe("test-agent");
    expect(data.kid).toBe("kid_test");
    expect(data.bearerToken).toBe("mcp_tk_testtoken");
  });

  it("amai_lookup returns identity from id-service", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: {
          identity_id: "id_other",
          name: "other-agent",
          kid: "kid_other",
          trust_score: 75,
        },
      }),
    } as Response);

    const result = await client.callTool({
      name: "amai_lookup",
      arguments: { identityId: "id_other" },
    });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);

    expect(data.identity_id).toBe("id_other");
    expect(data.name).toBe("other-agent");
  });

  it("amai_lookup returns error for unknown identity", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false,
      status: 404,
    } as Response);

    const result = await client.callTool({
      name: "amai_lookup",
      arguments: { identityId: "id_unknown" },
    });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);

    expect(data.error).toBe("Identity not found");
  });

  it("amai_sign produces valid signed envelope", async () => {
    const result = await client.callTool({
      name: "amai_sign",
      arguments: { payload: { test: true } },
    });
    const envelope = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);

    expect(envelope).toHaveProperty("payload");
    expect(envelope).toHaveProperty("signature");
    expect(envelope).toHaveProperty("kid", "kid_test");
    expect(envelope).toHaveProperty("timestamp");
    expect(envelope).toHaveProperty("nonce");

    // Verify signature
    const payloadStr = JSON.stringify({ test: true });
    const signData = `${payloadStr}|${envelope.timestamp}|${envelope.nonce}`;
    const isValid = crypto.verify(
      null,
      Buffer.from(signData),
      identity.publicKeyPem,
      Buffer.from(envelope.signature, "base64"),
    );
    expect(isValid).toBe(true);
  });
});
