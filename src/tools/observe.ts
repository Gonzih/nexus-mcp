import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";
import * as shepherdClient from "../clients/shepherd-client.js";
import * as soullogClient from "../clients/soullog-client.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

export function registerObserveTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_sessions — List sessions for an agent
  server.registerTool(
    "amai_sessions",
    {
      description: "List active and recent sessions for a spawned agent",
      inputSchema: {
        agentName: z.string().describe("Agent name to list sessions for"),
      },
    },
    async ({ agentName }) => {
      try {
        const result = await shepherdClient.listSessions(config, agentName);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_events — Query event log
  server.registerTool(
    "amai_events",
    {
      description: "Query the AMAI event log (soul-log) for agent activity",
      inputSchema: {
        topic: z.string().optional().describe("Filter by event topic"),
        identityId: z
          .string()
          .optional()
          .describe("Filter by identity ID (defaults to your own)"),
        startTime: z.string().optional().describe("ISO start time"),
        endTime: z.string().optional().describe("ISO end time"),
        limit: z
          .number()
          .optional()
          .describe("Max events to return (default 50)"),
      },
    },
    async ({ topic, identityId, startTime, endTime, limit }) => {
      const id = getIdentity();
      try {
        const events = await soullogClient.queryEvents(config, {
          topic,
          identityId: identityId || id.identityId,
          startTime,
          endTime,
          limit: limit || 50,
        });
        return text(JSON.stringify({ events, count: events.length }));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_cost — Query cost/spend for identity
  server.registerTool(
    "amai_cost",
    {
      description:
        "Query accumulated costs for an identity over a time period",
      inputSchema: {
        identityId: z
          .string()
          .optional()
          .describe("Identity ID (defaults to your own)"),
        startTime: z.string().optional().describe("ISO start time"),
        endTime: z.string().optional().describe("ISO end time"),
      },
    },
    async ({ identityId, startTime, endTime }) => {
      const id = getIdentity();
      try {
        const result = await soullogClient.queryCost(
          config,
          identityId || id.identityId,
          startTime,
          endTime,
        );
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );
}
