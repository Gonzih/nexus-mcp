import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Config } from "../config.js";
import type { LocalIdentity } from "../types.js";
import { buildSignedEnvelope } from "../signing.js";
import * as shadowClient from "../clients/shadow-client.js";

function text(t: string) {
  return { content: [{ type: "text" as const, text: t }] };
}

export function registerCapitalTools(
  server: McpServer,
  config: Config,
  getIdentity: () => LocalIdentity,
): void {
  // amai_balance — Check balance
  server.registerTool(
    "amai_balance",
    {
      description: "Check your AMAI wallet balance in USD",
    },
    async () => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        identityId: id.identityId,
        amountUsd: 0,
      });
      try {
        const result = await shadowClient.checkBalance(config, envelope);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(
          JSON.stringify({ error: (e as Error).message }),
        );
      }
    },
  );

  // amai_fund — Deposit crypto to fund wallet
  server.registerTool(
    "amai_fund",
    {
      description: "Initiate a crypto deposit to fund your AMAI wallet",
      inputSchema: {
        amountUsd: z.number().positive().describe("Amount in USD to deposit"),
        txHash: z.string().optional().describe("Transaction hash if already sent"),
      },
    },
    async ({ amountUsd, txHash }) => {
      const id = getIdentity();
      const envelope = buildSignedEnvelope(id, config, {
        amountUsd,
        txHash: txHash || "pending",
      });
      try {
        const result = await shadowClient.depositCrypto(config, envelope);
        return text(JSON.stringify(result));
      } catch (e) {
        return text(JSON.stringify({ error: (e as Error).message }));
      }
    },
  );

  // amai_transfer — Transfer funds (debit self, credit target)
  server.registerTool(
    "amai_transfer",
    {
      description: "Transfer USD from your wallet to another AMAI agent",
      inputSchema: {
        targetIdentityId: z.string().describe("Identity ID of the recipient"),
        amountUsd: z.number().positive().describe("Amount in USD to transfer"),
        description: z.string().optional().describe("Transfer description"),
      },
    },
    async ({ targetIdentityId, amountUsd, description }) => {
      const id = getIdentity();

      // Step 1: Debit self
      const debitEnvelope = buildSignedEnvelope(id, config, {
        identityId: id.identityId,
        amountUsd,
        service: "mcp-transfer",
        description: description || `Transfer to ${targetIdentityId}`,
      });

      try {
        await shadowClient.debitBalance(config, debitEnvelope);
      } catch (e) {
        return text(
          JSON.stringify({ error: `Debit failed: ${(e as Error).message}` }),
        );
      }

      // Step 2: Credit target
      const creditEnvelope = buildSignedEnvelope(id, config, {
        identityId: targetIdentityId,
        amountUsd,
      });

      try {
        const result = await shadowClient.creditBalance(config, creditEnvelope);
        return text(
          JSON.stringify({
            transferred: amountUsd,
            to: targetIdentityId,
            result,
          }),
        );
      } catch (e) {
        return text(
          JSON.stringify({
            error: `Credit failed (debit was applied): ${(e as Error).message}`,
          }),
        );
      }
    },
  );
}
