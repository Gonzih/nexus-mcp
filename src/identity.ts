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
  privateKeyPem: string,
): Promise<{ identity_id: string; kid: string } | null> {
  try {
    // Format timestamp to match Rust's DateTime<Utc>.to_rfc3339() output:
    // JS toISOString() → "2026-02-24T17:40:00.123Z"
    // Rust to_rfc3339() → "2026-02-24T17:40:00.123+00:00" (drops .000ms, uses +00:00 not Z)
    const now = new Date();
    const ms = now.getMilliseconds();
    let isoBase = now.toISOString().replace(/Z$/, "");
    // Remove .000 trailing zeros like Rust does (keeps non-zero ms)
    if (ms === 0) isoBase = isoBase.replace(/\.000$/, "");
    const timestamp = isoBase + "+00:00";

    const nonce = crypto.randomBytes(32).toString("hex");
    const signPayload = `${name}|${timestamp}|${nonce}`;
    const signature = crypto
      .sign(null, Buffer.from(signPayload), privateKeyPem)
      .toString("base64");

    const resp = await fetch(`${config.idServiceUrl}/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        public_key: publicKeyPem,
        key_type: "ed25519",
        signature,
        timestamp,
        nonce,
      }),
    });
    if (!resp.ok) {
      const text = await resp.text().catch(() => "");
      console.error(`[amai-mcp] id-service registration failed (${resp.status}): ${text}`);
      return null;
    }
    const result = (await resp.json()) as {
      success: boolean;
      data: { identity: { id: string } };
    };
    if (!result.success) return null;
    // kid = "kid_" + first 16 hex chars of SHA256(publicKeyPem) — mirrors id-service logic
    const kid = "kid_" + crypto
      .createHash("sha256")
      .update(publicKeyPem)
      .digest("hex")
      .slice(0, 16);
    return {
      identity_id: result.data.identity.id,
      kid,
    };
  } catch (e) {
    console.error(`[amai-mcp] id-service registration error: ${(e as Error).message}`);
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
 * Re-register all stored identities with id-service on startup.
 * id-service is in-memory — it loses state on restart. This ensures
 * existing MCP identities are always known to id-service.
 */
export async function syncAllIdentitiesWithIdService(
  config: Config,
): Promise<void> {
  const sql = db();
  const rows = await sql`SELECT * FROM mcp.identities`;
  let synced = 0;
  for (const row of rows) {
    const identity = toIdentity(row as Record<string, unknown>);
    try {
      const privateKeyPem = decryptPrivateKey(
        identity.encryptedPrivateKey,
        identity.iv,
        identity.tag,
        config.encryptionKey,
      );
      const result = await registerWithIdService(
        config,
        identity.name,
        identity.publicKeyPem,
        privateKeyPem,
      );
      if (result) {
        // Update stored identity with real id-service identity_id + kid
        if (result.identity_id !== identity.identityId || result.kid !== identity.kid) {
          const sql = db();
          await sql`
            UPDATE mcp.identities
            SET identity_id = ${result.identity_id}, kid = ${result.kid}
            WHERE id = ${identity.id}
          `;
        }
        synced++;
      }
    } catch {
      // skip identities we can't decrypt
    }
  }
  if (rows.length > 0) {
    console.log(`[amai-mcp] Synced ${synced}/${rows.length} identities with id-service`);
  }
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
    keyPair.privateKeyPem,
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
