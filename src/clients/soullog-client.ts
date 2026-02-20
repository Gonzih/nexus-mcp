import type { Config } from "../config.js";

function url(config: Config, path: string): string {
  return `${config.soullogServiceUrl}${path}`;
}

// ── Event Ingestion ──────────────────────────────────────────

export async function ingestEvent(
  config: Config,
  event: {
    topic: string;
    identityId: string;
    payload: Record<string, unknown>;
  },
): Promise<void> {
  const resp = await fetch(url(config, "/ingest"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(event),
  });
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`soullog /ingest failed (${resp.status}): ${body}`);
  }
}

// ── Event Querying ───────────────────────────────────────────

export interface EventQuery {
  topic?: string;
  identityId?: string;
  startTime?: string;
  endTime?: string;
  limit?: number;
}

export async function queryEvents(
  config: Config,
  query: EventQuery,
): Promise<unknown[]> {
  const params = new URLSearchParams();
  if (query.topic) params.set("topic", query.topic);
  if (query.identityId) params.set("identityId", query.identityId);
  if (query.startTime) params.set("startTime", query.startTime);
  if (query.endTime) params.set("endTime", query.endTime);
  if (query.limit) params.set("limit", String(query.limit));

  const resp = await fetch(url(config, `/query?${params.toString()}`));
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`soullog /query failed (${resp.status}): ${body}`);
  }
  const result = (await resp.json()) as {
    success: boolean;
    data: { events: unknown[] };
  };
  return result.success ? result.data.events : [];
}

// ── Cost Query ───────────────────────────────────────────────

export async function queryCost(
  config: Config,
  identityId: string,
  startTime?: string,
  endTime?: string,
): Promise<unknown> {
  const params = new URLSearchParams({ identityId });
  if (startTime) params.set("startTime", startTime);
  if (endTime) params.set("endTime", endTime);

  const resp = await fetch(url(config, `/cost?${params.toString()}`));
  if (!resp.ok) {
    const body = await resp.text();
    throw new Error(`soullog /cost failed (${resp.status}): ${body}`);
  }
  const result = (await resp.json()) as { success: boolean; data: unknown };
  return result.success ? result.data : null;
}
