import { describe, it, expect, vi, beforeEach } from "vitest";
import crypto from "crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { registerResources } from "../src/resources.js";
import type { Config } from "../src/config.js";
import type { LocalIdentity } from "../src/types.js";

const config: Config = {
  port: 8089, databaseUrl: "", idServiceUrl: "http://localhost:8080",
  shepherdServiceUrl: "http://localhost:8084", shadowServiceUrl: "http://localhost:8085",
  soullogServiceUrl: "http://localhost:8086", encryptionKey: "a".repeat(64),
};

const identity: LocalIdentity = {
  id: "mcp_test", identityId: "id_test", name: "test-agent", kid: "kid_test",
  publicKeyPem: "pem", encryptedPrivateKey: "", iv: "", tag: "",
  bearerToken: "tk_test", createdAt: "2026-01-01T00:00:00Z", lastActiveAt: "2026-01-02T00:00:00Z",
};

describe("resources", () => {
  let client: Client;

  beforeEach(async () => {
    vi.restoreAllMocks();
    const server = new McpServer({ name: "test", version: "0.1.0" });
    registerResources(server, config, () => identity);
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st);
    client = new Client({ name: "test-client", version: "0.1.0" });
    await client.connect(ct);
  });

  it("lists resources", async () => {
    const resources = await client.listResources();
    const names = resources.resources.map((r) => r.name);
    expect(names).toContain("amai_me");
    expect(names).toContain("amai_inbox");
    expect(names).toContain("amai_sessions");
  });

  it("reads amai://me resource", async () => {
    const result = await client.readResource({ uri: "amai://me" });
    const content = result.contents[0];
    expect(content.uri).toBe("amai://me");
    const data = JSON.parse(content.text as string);
    expect(data.id).toBe("mcp_test");
    expect(data.name).toBe("test-agent");
    expect(data.bearerToken).toBe("tk_test");
  });

  it("reads amai://me/inbox stub", async () => {
    const result = await client.readResource({ uri: "amai://me/inbox" });
    const data = JSON.parse(result.contents[0].text as string);
    expect(data.note).toContain("amai_inbox tool");
  });
});
