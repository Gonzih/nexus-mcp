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
      description: "Spawn a new sub-agent Docker container via the shepherd service. The agent runs amai/agent:latest with Anthropic provider.",
      inputSchema: {
        name: z.string().describe("Unique name for the agent"),
        systemPrompt: z.string().optional().describe("System prompt for the agent"),
        maxTurns: z.number().optional().describe("Maximum conversation turns (default: 100)"),
        task: z.string().optional().describe("Initial task to give the agent as its first message"),
      },
    },
    async ({ name, systemPrompt, maxTurns, task }) => {
      const id = getIdentity();
      const anthropicKey = process.env.ANTHROPIC_API_KEY || "";
      // Step 1: register the agent definition
      const regEnvelope = buildSignedEnvelope(id, config, {
        name,
        description: systemPrompt || "AMAI sub-agent",
        source: {
          type: "docker",
          image: "amai/agent",
          tag: "latest",
          configPath: "/etc/amai/anthropic.toml",
        },
        config: {
          systemPrompt: systemPrompt || "You are an AMAI sub-agent. Execute tasks efficiently.",
          maxTurns: maxTurns || 100,
          timeout: 30,
          env: anthropicKey ? { ANTHROPIC_API_KEY: anthropicKey } : {},
        },
      });
      try {
        const agentDef = await shepherdClient.spawnAgent(config, regEnvelope) as { id: string };
        // Step 2: start a session (task is passed via amai_message after startup)
        const startEnvelope = buildSignedEnvelope(id, config, {
          env: anthropicKey ? { ANTHROPIC_API_KEY: anthropicKey } : {},
        });
        const session = await shepherdClient.startAgent(config, startEnvelope, agentDef.id);
        return text(JSON.stringify({ agent: agentDef, session }));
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
