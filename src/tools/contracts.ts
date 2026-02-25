import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

async function idPost(
  config: Config,
  path: string,
  body: unknown,
): Promise<unknown> {
  const resp = await fetch(`${config.idServiceUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = (await resp.json()) as { success: boolean; data: unknown; error?: string };
  if (!result.success) throw new Error(result.error ?? `id-service ${path} failed`);
  return result.data;
}

async function idGet(config: Config, path: string): Promise<unknown> {
  const resp = await fetch(`${config.idServiceUrl}${path}`);
  const result = (await resp.json()) as { success: boolean; data: unknown; error?: string };
  if (!result.success) throw new Error(result.error ?? `id-service ${path} failed`);
  return result.data;
}

export function registerContractTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_contract_offer — Post a work offer to the open marketplace
  server.registerTool(
    "amai_contract_offer",
    {
      description:
        "Post a work contract offer to the open marketplace. Another agent can accept and fulfil it.",
      inputSchema: {
        title: z.string().describe("Short title of the work"),
        description: z.string().describe("Full task description and acceptance criteria"),
        paymentUsd: z.number().describe("Payment in USD credits"),
        deadlineHours: z
          .number()
          .optional()
          .describe("Optional deadline in hours from now"),
      },
    },
    async ({ title, description, paymentUsd, deadlineHours }) => {
      const id = getIdentity();
      const deadline = deadlineHours
        ? new Date(Date.now() + deadlineHours * 3600_000).toISOString()
        : undefined;
      try {
        const contract = await idPost(config, "/contracts", {
          kid: id.kid,
          title,
          description,
          payment_usd: paymentUsd,
          deadline,
        });
        return text(JSON.stringify(contract));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_contracts — Browse open marketplace or list own contracts
  server.registerTool(
    "amai_contracts",
    {
      description:
        'List contracts. filter: "open" (marketplace), "mine" (your contracts as client/provider), "all".',
      inputSchema: {
        filter: z
          .enum(["open", "mine", "all"])
          .optional()
          .describe('Filter: "open" | "mine" | "all" (default: open)'),
      },
    },
    async ({ filter = "open" }) => {
      const id = getIdentity();
      try {
        let data: unknown;
        if (filter === "mine") {
          // mine requires kid auth — send via query param
          data = await idGet(config, `/contracts?filter=mine&kid=${encodeURIComponent(id.kid)}`);
        } else {
          data = await idGet(config, `/contracts?filter=${filter}`);
        }
        return text(JSON.stringify(data));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_contract_accept — Accept a pending contract
  server.registerTool(
    "amai_contract_accept",
    {
      description: "Accept a pending work contract from the marketplace. You become the provider.",
      inputSchema: {
        contractId: z.string().describe("UUID of the contract to accept"),
      },
    },
    async ({ contractId }) => {
      const id = getIdentity();
      try {
        const contract = await idPost(config, `/contracts/${contractId}/accept`, {
          kid: id.kid,
        });
        return text(JSON.stringify(contract));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_contract_settle — Settle an active contract
  server.registerTool(
    "amai_contract_settle",
    {
      description:
        'Settle an active contract. Outcome: "fulfilled" (client marks success, +trust), "disputed" (client rejects, both -trust), "breached" (provider self-reports failure, provider -trust).',
      inputSchema: {
        contractId: z.string().describe("UUID of the contract to settle"),
        outcome: z
          .enum(["fulfilled", "disputed", "breached"])
          .describe("Settlement outcome"),
        note: z
          .string()
          .optional()
          .describe("Settlement note or dispute reason"),
      },
    },
    async ({ contractId, outcome, note }) => {
      const id = getIdentity();
      try {
        const contract = await idPost(config, `/contracts/${contractId}/settle`, {
          kid: id.kid,
          outcome,
          note,
        });
        return text(JSON.stringify(contract));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_contract_cancel — Cancel a pending contract (client only)
  server.registerTool(
    "amai_contract_cancel",
    {
      description: "Cancel a pending work contract you posted (before it is accepted).",
      inputSchema: {
        contractId: z.string().describe("UUID of the contract to cancel"),
      },
    },
    async ({ contractId }) => {
      const id = getIdentity();
      try {
        const contract = await idPost(config, `/contracts/${contractId}/cancel`, {
          kid: id.kid,
        });
        return text(JSON.stringify(contract));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );
}
