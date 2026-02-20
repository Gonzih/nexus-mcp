import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";
import { buildSignedEnvelope } from "../signing.js";
import * as shepherdClient from "../clients/shepherd-client.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

export function registerScheduleTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_schedule — Create a scheduled task for an agent
  server.registerTool(
    "amai_schedule",
    {
      description: "Schedule a recurring or one-time task for an agent",
      inputSchema: {
        agentName: z.string().describe("Agent to assign the task to"),
        cron: z.string().describe("Cron expression (e.g. '0 */6 * * *' for every 6 hours)"),
        task: z.string().describe("Task description / prompt for the agent"),
        maxRuns: z.number().optional().describe("Maximum number of executions (default: unlimited)"),
      },
    },
    async ({ agentName, cron, task, maxRuns }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        agentName,
        cron,
        task,
        maxRuns,
      });
      try {
        const result = await shepherdClient.createSchedule(config, envelope);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_schedules — List all scheduled tasks
  server.registerTool(
    "amai_schedules",
    {
      description: "List all scheduled tasks across your agents",
    },
    async () => {
      try {
        const result = await shepherdClient.listSchedules(config);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );
}
