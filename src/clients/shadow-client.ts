import type { Config } from "../config.js";
import type { SignedEnvelope } from "../types.js";

function url(config: Config, path: string): string {
  return `${config.shadowServiceUrl}${path}`;
}

async function post(
  config: Config,
  path: string,
  envelope: SignedEnvelope,
): Promise<unknown> {
  const resp = await fetch(url(config, path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(envelope),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`shadow ${path} failed (${resp.status}): ${body}`);
  }
  const result = (await resp.json()) as { success: boolean; data: unknown };
  if (!result.success) throw new Error(`shadow ${path} returned error`);
  return result.data;
}

// ── Balance Operations (via inter-service signed envelope) ───

export async function checkBalance(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/interservice/balance/check", envelope);
}

export async function debitBalance(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/interservice/balance/debit", envelope);
}

export async function creditBalance(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/interservice/balance/credit", envelope);
}

export async function depositCrypto(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/interservice/agent/deposit/crypto", envelope);
}
