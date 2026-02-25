import type { Config } from "../config.js";
import type { SignedEnvelope } from "../types.js";

function url(config: Config, path: string): string {
  return `${config.shepherdServiceUrl}${path}`;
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
    throw new Error(`shepherd ${path} failed (${resp.status}): ${body}`);
  }
  const result = (await resp.json()) as { success: boolean; data: unknown };
  if (!result.success) throw new Error(`shepherd ${path} returned error`);
  return result.data;
}

async function get(config: Config, path: string): Promise<unknown> {
  const resp = await fetch(url(config, path));
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`shepherd ${path} failed (${resp.status}): ${body}`);
  }
  const result = (await resp.json()) as { success: boolean; data: unknown };
  if (!result.success) throw new Error(`shepherd ${path} returned error`);
  return result.data;
}

// ── Agent Management ─────────────────────────────────────────

export async function spawnAgent(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/agents", envelope);
}

export async function startAgent(
  config: Config,
  envelope: SignedEnvelope,
  agentId: string,
): Promise<unknown> {
  return post(config, `/agents/${agentId}/start`, envelope);
}

export async function stopAgent(
  config: Config,
  envelope: SignedEnvelope,
  agentName: string,
): Promise<unknown> {
  return post(config, `/agents/${agentName}/stop`, envelope);
}

export async function pauseAgent(
  config: Config,
  envelope: SignedEnvelope,
  agentName: string,
): Promise<unknown> {
  return post(config, `/agents/${agentName}/pause`, envelope);
}

export async function resumeAgent(
  config: Config,
  envelope: SignedEnvelope,
  agentName: string,
): Promise<unknown> {
  return post(config, `/agents/${agentName}/resume`, envelope);
}

// ── Sessions ─────────────────────────────────────────────────

export async function listSessions(
  config: Config,
  agentName: string,
): Promise<unknown> {
  return get(config, `/agents/${agentName}/sessions`);
}

// ── Schedules ────────────────────────────────────────────────

export async function createSchedule(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/schedules", envelope);
}

export async function listSchedules(config: Config): Promise<unknown> {
  return get(config, "/schedules");
}

// ── Teams ────────────────────────────────────────────────────

export async function createTeam(
  config: Config,
  envelope: SignedEnvelope,
): Promise<unknown> {
  return post(config, "/teams", envelope);
}

export async function addTeamMember(
  config: Config,
  envelope: SignedEnvelope,
  teamId: string,
): Promise<unknown> {
  return post(config, `/teams/${teamId}/members`, envelope);
}

export async function broadcastToTeam(
  config: Config,
  envelope: SignedEnvelope,
  teamId: string,
): Promise<unknown> {
  return post(config, `/teams/${teamId}/broadcast`, envelope);
}
