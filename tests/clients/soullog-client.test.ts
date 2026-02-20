import { describe, it, expect, vi, beforeEach } from "vitest";
import * as soullogClient from "../../src/clients/soullog-client.js";
import type { Config } from "../../src/config.js";

const config: Config = {
  port: 8089,
  databaseUrl: "postgres://test@localhost/test",
  idServiceUrl: "http://localhost:8080",
  shepherdServiceUrl: "http://localhost:8084",
  shadowServiceUrl: "http://localhost:8085",
  soullogServiceUrl: "http://localhost:8086",
  encryptionKey: "a".repeat(64),
};

describe("soullog-client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("ingestEvent", () => {
    it("posts event to soullog", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      } as Response);

      await soullogClient.ingestEvent(config, {
        topic: "agent.action",
        identityId: "id_abc",
        payload: { action: "spawn" },
      });

      expect(spy).toHaveBeenCalledWith(
        "http://localhost:8086/ingest",
        expect.objectContaining({ method: "POST" }),
      );
    });

    it("throws on failure", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "Error",
      } as Response);

      await expect(
        soullogClient.ingestEvent(config, {
          topic: "test",
          identityId: "id",
          payload: {},
        }),
      ).rejects.toThrow("soullog");
    });
  });

  describe("queryEvents", () => {
    it("returns events array", async () => {
      const events = [
        { id: "e1", topic: "agent.action", payload: {} },
        { id: "e2", topic: "agent.action", payload: {} },
      ];

      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { events } }),
      } as Response);

      const result = await soullogClient.queryEvents(config, {
        topic: "agent.action",
        limit: 10,
      });

      expect(result).toEqual(events);
      expect(result).toHaveLength(2);
    });

    it("returns empty on error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "Error",
      } as Response);

      await expect(
        soullogClient.queryEvents(config, {}),
      ).rejects.toThrow();
    });

    it("passes query params correctly", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { events: [] } }),
      } as Response);

      await soullogClient.queryEvents(config, {
        topic: "test",
        identityId: "id_abc",
        startTime: "2026-01-01",
        endTime: "2026-01-02",
        limit: 25,
      });

      const callUrl = spy.mock.calls[0][0] as string;
      expect(callUrl).toContain("topic=test");
      expect(callUrl).toContain("identityId=id_abc");
      expect(callUrl).toContain("limit=25");
    });
  });

  describe("queryCost", () => {
    it("returns cost data", async () => {
      const data = { totalCost: 12.5, eventCount: 100 };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await soullogClient.queryCost(config, "id_abc");
      expect(result).toEqual(data);
    });

    it("throws on error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "Error",
      } as Response);

      await expect(
        soullogClient.queryCost(config, "id_abc"),
      ).rejects.toThrow("soullog");
    });
  });
});
