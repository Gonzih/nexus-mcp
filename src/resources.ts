import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "./config.js";
import type { LocalIdentity } from "./types.js";
import * as idClient from "./clients/id-client.js";
import * as shepherdClient from "./clients/shepherd-client.js";

export function registerResources(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai://me — Current agent identity
  server.registerResource("amai_me", "amai://me", {
    description: "Your AMAI agent identity, key info, and bearer token",
    mimeType: "application/json",
  }, async () => {
    const id = getIdentity();
    return {
      contents: [
        {
          uri: "amai://me",
          mimeType: "application/json",
          text: JSON.stringify({
            id: id.id,
            identityId: id.identityId,
            name: id.name,
            kid: id.kid,
            bearerToken: id.bearerToken,
            createdAt: id.createdAt,
            lastActiveAt: id.lastActiveAt,
          }),
        },
      ],
    };
  });

  // amai://me/inbox — Messages inbox
  server.registerResource("amai_inbox", "amai://me/inbox", {
    description: "Messages received from other AMAI agents",
    mimeType: "application/json",
  }, async () => {
    // Note: inbox requires signed envelope auth which resource reads don't easily support
    // Return a stub directing user to use amai_inbox tool
    return {
      contents: [
        {
          uri: "amai://me/inbox",
          mimeType: "application/json",
          text: JSON.stringify({
            note: "Use the amai_inbox tool for authenticated inbox access",
          }),
        },
      ],
    };
  });

  // amai://me/sessions — Active sessions
  server.registerResource("amai_sessions", "amai://me/sessions", {
    description: "Active agent sessions spawned by you",
    mimeType: "application/json",
  }, async () => {
    return {
      contents: [
        {
          uri: "amai://me/sessions",
          mimeType: "application/json",
          text: JSON.stringify({
            note: "Use the amai_sessions tool with an agent name to query sessions",
          }),
        },
      ],
    };
  });

  // amai://session/{id} — Session details template
  server.registerResource(
    "amai_session",
    new ResourceTemplate("amai://session/{sessionId}", { list: undefined }),
    {
      description: "Details of a specific agent session",
      mimeType: "application/json",
    },
    async (uri, params) => {
      const sessionId = Array.isArray(params.sessionId) ? params.sessionId[0] : params.sessionId;
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify({
              sessionId,
              note: "Use amai_sessions and amai_events tools for session data",
            }),
          },
        ],
      };
    },
  );

  // amai://agent/{name} — Agent details template
  server.registerResource(
    "amai_agent",
    new ResourceTemplate("amai://agent/{agentName}", { list: undefined }),
    {
      description: "Details of a named agent definition",
      mimeType: "application/json",
    },
    async (uri, params) => {
      const agentName = Array.isArray(params.agentName) ? params.agentName[0] : params.agentName;
      try {
        const info = await idClient.getIdentity(config, agentName);
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify(info || { name: agentName, error: "Not found" }),
            },
          ],
        };
      } catch {
        return {
          contents: [
            {
              uri: uri.href,
              mimeType: "application/json",
              text: JSON.stringify({ name: agentName, error: "Lookup failed" }),
            },
          ],
        };
      }
    },
  );
}
