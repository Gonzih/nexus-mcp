import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";
import { buildSignedEnvelope } from "../signing.js";
import * as shepherdClient from "../clients/shepherd-client.js";
import * as idClient from "../clients/id-client.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

export function registerTeamTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_create_team — Create a new agent team
  server.registerTool(
    "amai_create_team",
    {
      description: "Create a new team of agents you can coordinate",
      inputSchema: {
        name: z.string().describe("Team name"),
        description: z.string().optional().describe("Team description"),
      },
    },
    async ({ name, description }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        name,
        description: description || "",
        ownerId: id.identityId,
      });
      try {
        const result = await shepherdClient.createTeam(config, envelope);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_delegate — Add an agent to a team
  server.registerTool(
    "amai_delegate",
    {
      description: "Add an agent to one of your teams",
      inputSchema: {
        teamId: z.string().describe("Team ID"),
        agentName: z.string().describe("Name of the agent to add"),
        role: z.string().optional().describe("Role within the team"),
      },
    },
    async ({ teamId, agentName, role }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        agentName,
        role: role || "member",
      });
      try {
        const result = await shepherdClient.addTeamMember(
          config,
          envelope,
          teamId,
        );
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_message — Send a message to another agent
  server.registerTool(
    "amai_message",
    {
      description: "Send a message to another AMAI agent by identity ID",
      inputSchema: {
        toIdentityId: z.string().describe("Recipient identity ID"),
        content: z.string().describe("Message content"),
      },
    },
    async ({ toIdentityId, content }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        to_identity_id: toIdentityId,
        content,
      });
      try {
        const result = await idClient.sendMessage(config, envelope);
        if (!result) return text(JSON.stringify({ error: "Failed to send message" }));
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_inbox — Check inbox for messages
  server.registerTool(
    "amai_inbox",
    {
      description: "Check your message inbox for messages from other agents",
    },
    async () => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        identity_id: id.identityId,
      });
      try {
        const messages = await idClient.getInbox(config, envelope);
        return text(JSON.stringify({ messages, count: messages.length }));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_broadcast — Send a message to all team members
  server.registerTool(
    "amai_broadcast",
    {
      description: "Broadcast a message to all agents in a team",
      inputSchema: {
        teamId: z.string().describe("Team ID to broadcast to"),
        message: z.string().describe("Message to broadcast"),
      },
    },
    async ({ teamId, message }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, { message });
      try {
        const result = await shepherdClient.broadcastToTeam(
          config,
          envelope,
          teamId,
        );
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );
}
