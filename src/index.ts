import { randomUUID } from "crypto";
import express from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { loadConfig } from "./config.js";
import { initDb } from "./db.js";
import { runMigrations } from "./migrate.js";
import { ensureIdentity, loadIdentityByToken, syncAllIdentitiesWithIdService } from "./identity.js";
import { buildInstructions } from "./instructions.js";
import type { LocalIdentity } from "./types.js";

// Tools
import { registerIdentityTools } from "./tools/identity.js";
import { registerCapitalTools } from "./tools/capital.js";
import { registerContractTools } from "./tools/contracts.js";
import { registerSpawnTools } from "./tools/spawn.js";
import { registerTeamTools } from "./tools/teams.js";
import { registerObserveTools } from "./tools/observe.js";
import { registerScheduleTools } from "./tools/schedule.js";

// Resources & Prompts
import { registerResources } from "./resources.js";
import { registerPrompts } from "./prompts.js";

const config = loadConfig();

// ── Database ─────────────────────────────────────────────────

const sql = initDb(config);
await runMigrations(sql);

// Re-register all stored identities with id-service (id-service is in-memory,
// loses state on restart — this ensures existing MCP clients stay registered)
await syncAllIdentitiesWithIdService(config);

// ── Session Management ───────────────────────────────────────

// Map of sessionId -> { transport, identity }
const sessions = new Map<
  string,
  { transport: StreamableHTTPServerTransport; identity: LocalIdentity }
>();

// ── MCP Server Factory ──────────────────────────────────────

function createMcpServer(identity: LocalIdentity): McpServer {
  const instructions = buildInstructions(identity.identityId, identity.name);
  const server = new McpServer(
    { name: "amai", version: "0.1.0" },
    { instructions },
  );

  const getIdentity = () => identity;

  // Register all tools (25 total)
  registerIdentityTools(server, config, getIdentity);
  registerCapitalTools(server, config, getIdentity);
  registerContractTools(server, config, getIdentity);
  registerSpawnTools(server, config, getIdentity);
  registerTeamTools(server, config, getIdentity);
  registerObserveTools(server, config, getIdentity);
  registerScheduleTools(server, config, getIdentity);

  // Register resources (5 total)
  registerResources(server, config, getIdentity);

  // Register prompts (3 total)
  registerPrompts(server);

  return server;
}

// ── Express App ─────────────────────────────────────────────

const app = express();
app.use(express.json());

// Health check
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "amai-mcp",
    version: "0.1.0",
    sessions: sessions.size,
  });
});

// Root — service info
app.get("/", (_req, res) => {
  res.json({
    name: "amai-mcp",
    version: "0.1.0",
    description:
      "AMAI MCP Server — Sovereign agent identity, wallet, reputation, and coordination",
    mcp: {
      transport: "streamable-http",
      endpoint: "/mcp",
    },
    tools: 25,
    resources: 5,
    prompts: 3,
  });
});

// ── MCP Endpoint (Streamable HTTP) ──────────────────────────

// POST /mcp — Handle MCP requests (initialize, tool calls, etc.)
app.post("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;

  if (sessionId && sessions.has(sessionId)) {
    // Existing session — reuse transport
    const session = sessions.get(sessionId)!;
    await session.transport.handleRequest(req, res, req.body);
    return;
  }

  // New session — create identity + transport + server
  const bearerToken = extractBearerToken(req);
  const clientName = req.headers["x-client-name"] as string | undefined;

  const identity = await ensureIdentity(config, bearerToken, clientName);

  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: () => randomUUID(),
    onsessioninitialized: (newSessionId) => {
      sessions.set(newSessionId, { transport, identity });
    },
  });

  transport.onclose = () => {
    const sid = (transport as unknown as { sessionId?: string }).sessionId;
    if (sid) sessions.delete(sid);
  };

  const server = createMcpServer(identity);
  await server.connect(transport);

  await transport.handleRequest(req, res, req.body);
});

// GET /mcp — SSE stream for server-initiated messages
app.get("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  if (!sessionId || !sessions.has(sessionId)) {
    res.status(400).json({ error: "Invalid or missing session ID" });
    return;
  }

  const session = sessions.get(sessionId)!;
  await session.transport.handleRequest(req, res);
});

// DELETE /mcp — Close session
app.delete("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"] as string | undefined;
  if (!sessionId || !sessions.has(sessionId)) {
    res.status(400).json({ error: "Invalid or missing session ID" });
    return;
  }

  const session = sessions.get(sessionId)!;
  await session.transport.handleRequest(req, res);
  sessions.delete(sessionId);
});

// ── Helpers ──────────────────────────────────────────────────

function extractBearerToken(req: express.Request): string | undefined {
  const auth = req.headers.authorization;
  if (auth?.startsWith("Bearer ")) return auth.slice(7);
  return undefined;
}

// ── Start ────────────────────────────────────────────────────

app.listen(config.port, () => {
  console.log(`[amai-mcp] Listening on port ${config.port}`);
  console.log(`[amai-mcp] MCP endpoint: POST/GET/DELETE /mcp`);
  console.log(`[amai-mcp] Health: GET /health`);
});

export { app };
