import { z } from "zod";

// ── API Response Envelope ────────────────────────────────────

export function ok<T>(data: T) {
  return { success: true as const, data };
}

export function err(error: string, detail?: string) {
  return { success: false as const, error, detail };
}

// ── Local Identity (MCP client identity stored in PostgreSQL) ─

export interface LocalIdentity {
  id: string; // mcp_<random>
  identityId: string; // from id-service registration
  name: string;
  kid: string; // key ID from id-service
  publicKeyPem: string;
  encryptedPrivateKey: string; // AES-256-GCM encrypted
  iv: string;
  tag: string;
  bearerToken: string; // API key for returning clients
  createdAt: string;
  lastActiveAt: string;
}

// ── Signed Envelope ──────────────────────────────────────────

export interface SignedEnvelope {
  payload: unknown;
  signature: string;
  kid: string;
  timestamp: string;
  nonce: string;
}

// ── id-service Register Response ─────────────────────────────

export const IdRegisterResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    identity_id: z.string(),
    kid: z.string(),
  }),
});

// ── id-service Verify Response ───────────────────────────────

export const IdVerifyResponseSchema = z.object({
  success: z.boolean(),
  data: z.object({
    verified: z.boolean(),
    identity_id: z.string(),
    name: z.string(),
    kid: z.string(),
    trust_score: z.number(),
  }),
});
