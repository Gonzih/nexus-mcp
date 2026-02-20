import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";
import { buildSignedEnvelope } from "../signing.js";
import * as shepherdClient from "../clients/shepherd-client.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

export function registerSpawnTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_spawn — Spawn a new agent via shepherd
  server.registerTool(
    "amai_spawn",
    {
      description: "Spawn a new sub-agent via the shepherd service",
      inputSchema: {
        name: z.string().describe("Unique name for the agent"),
        model: z.string().optional().describe("LLM model to use (default: minimax)"),
        systemPrompt: z.string().optional().describe("System prompt for the agent"),
        maxTurns: z.number().optional().describe("Maximum conversation turns"),
        timeout: z.number().optional().describe("Timeout in seconds per turn"),
      },
    },
    async ({ name, model, systemPrompt, maxTurns, timeout }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        name,
        source: { type: "mcp", model: model || "minimax" },
        config: {
          systemPrompt: systemPrompt || "You are an AMAI agent.",
          maxTurns: maxTurns || 100,
          timeout: timeout || 30,
        },
      });
      try {
        const result = await shepherdClient.spawnAgent(config, envelope);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_stop — Stop a running agent
  server.registerTool(
    "amai_stop",
    {
      description: "Stop a running sub-agent",
      inputSchema: {
        agentName: z.string().describe("Name of the agent to stop"),
      },
    },
    async ({ agentName }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {});
      try {
        const result = await shepherdClient.stopAgent(config, envelope, agentName);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_pause — Pause a running agent
  server.registerTool(
    "amai_pause",
    {
      description: "Pause a running sub-agent (can be resumed later)",
      inputSchema: {
        agentName: z.string().describe("Name of the agent to pause"),
      },
    },
    async ({ agentName }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {});
      try {
        const result = await shepherdClient.pauseAgent(config, envelope, agentName);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_resume — Resume a paused agent
  server.registerTool(
    "amai_resume",
    {
      description: "Resume a paused sub-agent",
      inputSchema: {
        agentName: z.string().describe("Name of the agent to resume"),
      },
    },
    async ({ agentName }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {});
      try {
        const result = await shepherdClient.resumeAgent(config, envelope, agentName);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );
}
