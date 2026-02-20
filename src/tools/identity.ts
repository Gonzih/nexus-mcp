import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";
import { buildSignedEnvelope } from "../signing.js";
import * as idClient from "../clients/id-client.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

export function registerIdentityTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_whoami — Return the agent's own identity info
  server.registerTool(
    "amai_whoami",
    {
      description: "Get your AMAI agent identity — ID, name, key ID, public key",
    },
    async () => {
      const id = getIdentity();
      return text(
        JSON.stringify({
          id: id.id,
          identityId: id.identityId,
          name: id.name,
          kid: id.kid,
          publicKeyPem: id.publicKeyPem,
          createdAt: id.createdAt,
          bearerToken: id.bearerToken,
        }),
      );
    },
  );

  // amai_lookup — Lookup another identity by ID
  server.registerTool(
    "amai_lookup",
    {
      description: "Look up another AMAI agent by identity ID",
      inputSchema: {
        identityId: z.string().describe("The identity ID to look up"),
      },
    },
    async ({ identityId }) => {
      const info = await idClient.getIdentity(config, identityId);
      if (!info) return text(JSON.stringify({ error: "Identity not found" }));
      return text(JSON.stringify(info));
    },
  );

  // amai_sign — Sign arbitrary data with agent's Ed25519 key
  server.registerTool(
    "amai_sign",
    {
      description: "Sign data with your Ed25519 private key, producing a signed envelope",
      inputSchema: {
        payload: z.any().describe("Data to sign (string or object)"),
      },
    },
    async ({ payload }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, payload);
      return text(JSON.stringify(envelope));
    },
  );
}
