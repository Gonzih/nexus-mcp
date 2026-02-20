import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import type { Config } from "./config.js";
import db from "./db.js";
import type { LocalIdentity } from "./types.js";

// ── Ed25519 Key Generation ───────────────────────────────────

function generateKeyPair(): { publicKeyPem: string; privateKeyPem: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519", {
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  return { publicKeyPem: publicKey, privateKeyPem: privateKey };
}

// ── AES-256-GCM Encryption ──────────────────────────────────

function encryptPrivateKey(
  pem: string,
  keyHex: string,
): { encrypted: string; iv: string; tag: string } {
  const key = Buffer.from(keyHex, "hex");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv, {
    authTagLength: 16,
  });
  let encrypted = cipher.update(pem, "utf8", "base64");
  encrypted += cipher.final("base64");
  return {
    encrypted,
    iv: iv.toString("hex"),
    tag: cipher.getAuthTag().toString("hex"),
  };
}

export function decryptPrivateKey(
  encrypted: string,
  ivHex: string,
  tagHex: string,
  keyHex: string,
): string {
  const key = Buffer.from(keyHex, "hex");
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv, {
    authTagLength: 16,
  });
  decipher.setAuthTag(tag);
  let decrypted = decipher.update(encrypted, "base64", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

// ── id-service Registration ─────────────────────────────────

async function registerWithIdService(
  config: Config,
  name: string,
  publicKeyPem: string,
): Promise<{ identity_id: string; kid: string } | null> {
  try {
    const resp = await fetch(`${config.idServiceUrl}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, public_key_pem: publicKeyPem }),
    });
    if (!resp.ok) return null;
    const result = (await resp.json()) as {
      success: boolean;
      data: { identity_id: string; kid: string };
    };
    if (!result.success) return null;
    return result.data;
  } catch {
    return null;
  }
}

// ── Identity Persistence ────────────────────────────────────

function generateId(): string {
  return `mcp_${uuidv4().replace(/-/g, "").slice(0, 16)}`;
}

function generateBearerToken(): string {
  return `mcp_tk_${crypto.randomBytes(24).toString("hex")}`;
}

function toIdentity(row: Record<string, unknown>): LocalIdentity {
  return {
    id: row.id as string,
    identityId: row.identityId as string,
    name: row.name as string,
    kid: row.kid as string,
    publicKeyPem: row.publicKeyPem as string,
    encryptedPrivateKey: row.encryptedPrivateKey as string,
    iv: row.iv as string,
    tag: row.tag as string,
    bearerToken: row.bearerToken as string,
    createdAt: (row.createdAt as Date | string).toString(),
    lastActiveAt: (row.lastActiveAt as Date | string).toString(),
  };
}

export async function loadIdentityByToken(
  bearerToken: string,
): Promise<LocalIdentity | null> {
  const sql = db();
  const rows =
    await sql`SELECT * FROM mcp.identities WHERE bearer_token = ${bearerToken}`;
  if (rows.length === 0) return null;
  return toIdentity(rows[0] as Record<string, unknown>);
}

export async function loadIdentityById(
  id: string,
): Promise<LocalIdentity | null> {
  const sql = db();
  const rows = await sql`SELECT * FROM mcp.identities WHERE id = ${id}`;
  if (rows.length === 0) return null;
  return toIdentity(rows[0] as Record<string, unknown>);
}

export async function saveIdentity(identity: LocalIdentity): Promise<void> {
  const sql = db();
  await sql`
    INSERT INTO mcp.identities (
      id, identity_id, name, kid, public_key_pem,
      encrypted_private_key, iv, tag, bearer_token,
      created_at, last_active_at
    ) VALUES (
      ${identity.id}, ${identity.identityId}, ${identity.name}, ${identity.kid},
      ${identity.publicKeyPem}, ${identity.encryptedPrivateKey}, ${identity.iv},
      ${identity.tag}, ${identity.bearerToken},
      ${identity.createdAt}, ${identity.lastActiveAt}
    )
    ON CONFLICT (id) DO UPDATE SET
      last_active_at = EXCLUDED.last_active_at
  `;
}

/**
 * Ensure an identity exists for the MCP client.
 * If bearerToken is provided and matches a stored identity, return it.
 * Otherwise create a new identity, register with id-service, and store it.
 */
export async function ensureIdentity(
  config: Config,
  bearerToken?: string,
  clientName?: string,
): Promise<LocalIdentity> {
  // Try to find existing identity
  if (bearerToken) {
    const existing = await loadIdentityByToken(bearerToken);
    if (existing) {
      existing.lastActiveAt = new Date().toISOString();
      await saveIdentity(existing);
      return existing;
    }
  }

  // Create new identity
  const name = clientName || `mcp-agent-${Date.now()}`;
  const keyPair = generateKeyPair();
  const enc = encryptPrivateKey(keyPair.privateKeyPem, config.encryptionKey);

  // Register with id-service
  const idResult = await registerWithIdService(
    config,
    name,
    keyPair.publicKeyPem,
  );

  const id = generateId();
  const now = new Date().toISOString();

  const identity: LocalIdentity = {
    id,
    identityId: idResult?.identity_id || `local_${id}`,
    name,
    kid: idResult?.kid || `kid_${id}`,
    publicKeyPem: keyPair.publicKeyPem,
    encryptedPrivateKey: enc.encrypted,
    iv: enc.iv,
    tag: enc.tag,
    bearerToken: generateBearerToken(),
    createdAt: now,
    lastActiveAt: now,
  };

  await saveIdentity(identity);
  return identity;
}
