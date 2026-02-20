import crypto from "crypto";
import { v4 as uuidv4 } from "uuid";
import type { LocalIdentity, SignedEnvelope } from "./types.js";
import { decryptPrivateKey } from "./identity.js";
import type { Config } from "./config.js";

/**
 * Sign a payload and build a signed envelope for inter-service calls.
 */
export function buildSignedEnvelope(
  identity: LocalIdentity,
  config: Config,
  payload: unknown,
): SignedEnvelope {
  const privateKeyPem = decryptPrivateKey(
    identity.encryptedPrivateKey,
    identity.iv,
    identity.tag,
    config.encryptionKey,
  );

  const payloadStr =
    typeof payload === "string" ? payload : JSON.stringify(payload);
  const timestamp = new Date().toISOString();
  const nonce = uuidv4();

  // id-service expects signature over: payload|timestamp|nonce
  const signData = `${payloadStr}|${timestamp}|${nonce}`;
  const signature = crypto
    .sign(null, Buffer.from(signData), privateKeyPem)
    .toString("base64");

  return {
    payload,
    signature,
    kid: identity.kid,
    timestamp,
    nonce,
  };
}
