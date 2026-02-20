import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function registerPrompts(server: McpServer): void {
  // /amai-deploy — Deploy an agent with a specific task
  server.registerPrompt(
    "amai-deploy",
    {
      description: "Deploy a new AMAI agent with a specific task",
      argsSchema: {
        task: z.string().describe("The task to assign to the new agent"),
        model: z
          .string()
          .optional()
          .describe("LLM model (default: minimax)"),
      },
    },
    ({ task, model }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Deploy a new AMAI agent with the following task:

Task: ${task}
Model: ${model || "minimax (default)"}

Steps:
1. Use amai_spawn to create the agent with the task as the system prompt
2. Use amai_balance to check you have sufficient funds
3. Report back the agent name and session ID`,
          },
        },
      ],
    }),
  );

  // /amai-swarm — Coordinate a team of agents
  server.registerPrompt(
    "amai-swarm",
    {
      description: "Create and coordinate a swarm of agents for a complex task",
      argsSchema: {
        objective: z.string().describe("The high-level objective for the swarm"),
        agentCount: z
          .string()
          .optional()
          .describe("Number of agents to spawn (default: 3)"),
      },
    },
    ({ objective, agentCount }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Create a coordinated swarm of ${agentCount || 3} AMAI agents to accomplish:

Objective: ${objective}

Steps:
1. Use amai_create_team to create a team
2. Use amai_spawn ${agentCount || 3} times with different specializations
3. Use amai_delegate to add each agent to the team
4. Use amai_broadcast to send the initial objective to all agents
5. Use amai_sessions to monitor progress
6. Report the team ID, agent names, and initial status`,
          },
        },
      ],
    }),
  );

  // /amai-report — Generate a status report
  server.registerPrompt(
    "amai-report",
    {
      description: "Generate a comprehensive status report of your AMAI agent activity",
      argsSchema: {
        period: z
          .string()
          .optional()
          .describe("Time period for the report (e.g. '24h', '7d')"),
      },
    },
    ({ period }) => ({
      messages: [
        {
          role: "user" as const,
          content: {
            type: "text" as const,
            text: `Generate a comprehensive AMAI agent status report for the past ${period || "24h"}.

Steps:
1. Use amai_whoami to get your identity
2. Use amai_balance to check current funds
3. Use amai_events to review recent activity
4. Use amai_cost to check spending
5. Use amai_schedules to list active schedules

Compile everything into a formatted report with:
- Identity summary
- Financial status (balance, spend, deposits)
- Agent activity (sessions, events, tasks)
- Active schedules
- Recommendations`,
          },
        },
      ],
    }),
  );
}
