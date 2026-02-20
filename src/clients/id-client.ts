import type { Config } from "../config.js";
import type { SignedEnvelope } from "../types.js";

export interface IdentityInfo {
  identity_id: string;
  name: string;
  kid: string;
  trust_score: number;
  created_at: string;
}

export interface InboxMessage {
  id: string;
  from_identity_id: string;
  from_name: string;
  to_identity_id: string;
  content: string;
  created_at: string;
}

/**
 * Get identity info from id-service.
 */
export async function getIdentity(
  config: Config,
  identityId: string,
): Promise<IdentityInfo | null> {
  try {
    const resp = await fetch(`${config.idServiceUrl}/identity/${identityId}`);
    if (!resp.ok) return null;
    const result = (await resp.json()) as {
      success: boolean;
      data: IdentityInfo;
    };
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/**
 * Send a message to another identity via id-service.
 */
export async function sendMessage(
  config: Config,
  envelope: SignedEnvelope,
): Promise<{ messageId: string } | null> {
  try {
    const resp = await fetch(`${config.idServiceUrl}/messages/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envelope),
    });
    if (!resp.ok) return null;
    const result = (await resp.json()) as {
      success: boolean;
      data: { messageId: string };
    };
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

/**
 * Get inbox messages for an identity.
 */
export async function getInbox(
  config: Config,
  envelope: SignedEnvelope,
): Promise<InboxMessage[]> {
  try {
    const resp = await fetch(`${config.idServiceUrl}/messages/inbox`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(envelope),
    });
    if (!resp.ok) return [];
    const result = (await resp.json()) as {
      success: boolean;
      data: { messages: InboxMessage[] };
    };
    return result.success ? result.data.messages : [];
  } catch {
    return [];
  }
}
