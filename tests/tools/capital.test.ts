import { describe, it, expect, vi, beforeEach } from "vitest";
import crypto from "crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { registerCapitalTools } from "../../src/tools/capital.js";
import type { Config } from "../../src/config.js";
import type { LocalIdentity } from "../../src/types.js";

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
  return {
    id: "mcp_test", identityId: "id_test", name: "test", kid: "kid_test",
    publicKeyPem: publicKey, encryptedPrivateKey: encrypted,
    iv: iv.toString("hex"), tag: cipher.getAuthTag().toString("hex"),
    bearerToken: "tk", createdAt: "2026-01-01T00:00:00Z", lastActiveAt: "2026-01-01T00:00:00Z",
  };
}

const encKey = crypto.randomBytes(32).toString("hex");
const config: Config = {
  port: 8089, databaseUrl: "", idServiceUrl: "http://localhost:8080",
  shepherdServiceUrl: "http://localhost:8084", shadowServiceUrl: "http://localhost:8085",
  soullogServiceUrl: "http://localhost:8086", encryptionKey: encKey,
};

describe("capital tools", () => {
  let client: Client;

  beforeEach(async () => {
    vi.restoreAllMocks();
    const identity = makeTestIdentity(encKey);
    const server = new McpServer({ name: "test", version: "0.1.0" });
    registerCapitalTools(server, config, () => identity);
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st);
    client = new Client({ name: "test-client", version: "0.1.0" });
    await client.connect(ct);
  });

  it("amai_balance returns balance data", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { sufficient: true, balanceUsd: 250 } }),
    } as Response);

    const result = await client.callTool({ name: "amai_balance", arguments: {} });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);
    expect(data.balanceUsd).toBe(250);
  });

  it("amai_balance returns error on service failure", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: false, status: 500, text: async () => "Internal error",
    } as Response);

    const result = await client.callTool({ name: "amai_balance", arguments: {} });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);
    expect(data.error).toBeDefined();
  });

  it("amai_fund calls deposit endpoint", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      json: async () => ({ success: true, data: { depositId: "dep_1", status: "pending" } }),
    } as Response);

    const result = await client.callTool({
      name: "amai_fund",
      arguments: { amountUsd: 100, txHash: "0xabc" },
    });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);
    expect(data.depositId).toBe("dep_1");
  });

  it("amai_transfer debits and credits", async () => {
    let callCount = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      callCount++;
      return {
        ok: true,
        json: async () => ({ success: true, data: callCount === 1 ? { debited: 10 } : { credited: 10, balanceUsd: 60 } }),
      } as Response;
    });

    const result = await client.callTool({
      name: "amai_transfer",
      arguments: { targetIdentityId: "id_bob", amountUsd: 10 },
    });
    const data = JSON.parse((result.content as Array<{type: string; text: string}>)[0].text);
    expect(data.transferred).toBe(10);
    expect(data.to).toBe("id_bob");
    expect(callCount).toBe(2); // debit + credit
  });
});
