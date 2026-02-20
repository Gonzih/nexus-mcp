import { describe, it, expect, vi, beforeEach } from "vitest";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { registerPrompts } from "../src/prompts.js";

describe("prompts", () => {
  let client: Client;

  beforeEach(async () => {
    vi.restoreAllMocks();
    const server = new McpServer({ name: "test", version: "0.1.0" });
    registerPrompts(server);
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await server.connect(st);
    client = new Client({ name: "test-client", version: "0.1.0" });
    await client.connect(ct);
  });

  it("lists all prompts", async () => {
    const prompts = await client.listPrompts();
    const names = prompts.prompts.map((p) => p.name);
    expect(names).toContain("amai-deploy");
    expect(names).toContain("amai-swarm");
    expect(names).toContain("amai-report");
  });

  it("gets amai-deploy prompt with task", async () => {
    const result = await client.getPrompt({
      name: "amai-deploy",
      arguments: { task: "Monitor ETH price" },
    });
    const text = (result.messages[0].content as {type: string; text: string}).text;
    expect(text).toContain("Monitor ETH price");
    expect(text).toContain("amai_spawn");
  });

  it("gets amai-deploy prompt with model", async () => {
    const result = await client.getPrompt({
      name: "amai-deploy",
      arguments: { task: "Scan logs", model: "claude" },
    });
    const text = (result.messages[0].content as {type: string; text: string}).text;
    expect(text).toContain("claude");
  });

  it("gets amai-swarm prompt", async () => {
    const result = await client.getPrompt({
      name: "amai-swarm",
      arguments: { objective: "Find arbitrage", agentCount: "5" },
    });
    const text = (result.messages[0].content as {type: string; text: string}).text;
    expect(text).toContain("Find arbitrage");
    expect(text).toContain("5");
  });

  it("gets amai-report prompt with default period", async () => {
    const result = await client.getPrompt({
      name: "amai-report",
      arguments: {},
    });
    const text = (result.messages[0].content as {type: string; text: string}).text;
    expect(text).toContain("24h");
    expect(text).toContain("amai_whoami");
    expect(text).toContain("amai_balance");
  });

  it("gets amai-report prompt with custom period", async () => {
    const result = await client.getPrompt({
      name: "amai-report",
      arguments: { period: "7d" },
    });
    const text = (result.messages[0].content as {type: string; text: string}).text;
    expect(text).toContain("7d");
  });
});
