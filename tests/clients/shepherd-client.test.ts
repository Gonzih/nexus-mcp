import { describe, it, expect, vi, beforeEach } from "vitest";
import * as shepherdClient from "../../src/clients/shepherd-client.js";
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

const envelope = {
  payload: {},
  signature: "sig",
  kid: "kid",
  timestamp: "2026-01-01T00:00:00Z",
  nonce: "nonce",
};

describe("shepherd-client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("spawnAgent", () => {
    it("returns agent data on success", async () => {
      const data = { name: "agent-1", status: "running" };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shepherdClient.spawnAgent(config, envelope);
      expect(result).toEqual(data);
    });

    it("throws on error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => "Internal error",
      } as Response);

      await expect(
        shepherdClient.spawnAgent(config, envelope),
      ).rejects.toThrow("shepherd");
    });
  });

  describe("stopAgent", () => {
    it("calls correct endpoint", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { stopped: true } }),
      } as Response);

      await shepherdClient.stopAgent(config, envelope, "my-agent");
      expect(spy).toHaveBeenCalledWith(
        "http://localhost:8084/agents/my-agent/stop",
        expect.any(Object),
      );
    });
  });

  describe("pauseAgent", () => {
    it("calls pause endpoint", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { paused: true } }),
      } as Response);

      await shepherdClient.pauseAgent(config, envelope, "agent-x");
      expect(spy).toHaveBeenCalledWith(
        "http://localhost:8084/agents/agent-x/pause",
        expect.any(Object),
      );
    });
  });

  describe("resumeAgent", () => {
    it("calls resume endpoint", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { resumed: true } }),
      } as Response);

      await shepherdClient.resumeAgent(config, envelope, "agent-x");
      expect(spy).toHaveBeenCalledWith(
        "http://localhost:8084/agents/agent-x/resume",
        expect.any(Object),
      );
    });
  });

  describe("listSessions", () => {
    it("returns sessions", async () => {
      const data = { sessions: [{ id: "s1" }, { id: "s2" }] };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shepherdClient.listSessions(config, "agent-1");
      expect(result).toEqual(data);
    });
  });

  describe("createSchedule", () => {
    it("returns schedule data", async () => {
      const data = { id: "sched_1", cron: "0 * * * *" };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shepherdClient.createSchedule(config, envelope);
      expect(result).toEqual(data);
    });
  });

  describe("listSchedules", () => {
    it("returns schedules list", async () => {
      const data = { schedules: [] };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shepherdClient.listSchedules(config);
      expect(result).toEqual(data);
    });
  });

  describe("createTeam", () => {
    it("returns team data", async () => {
      const data = { id: "team_1", name: "alpha" };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shepherdClient.createTeam(config, envelope);
      expect(result).toEqual(data);
    });
  });

  describe("addTeamMember", () => {
    it("calls correct endpoint", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { added: true } }),
      } as Response);

      await shepherdClient.addTeamMember(config, envelope, "team_1");
      expect(spy).toHaveBeenCalledWith(
        "http://localhost:8084/teams/team_1/members",
        expect.any(Object),
      );
    });
  });

  describe("broadcastToTeam", () => {
    it("calls correct endpoint", async () => {
      const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { sent: 3 } }),
      } as Response);

      await shepherdClient.broadcastToTeam(config, envelope, "team_1");
      expect(spy).toHaveBeenCalledWith(
        "http://localhost:8084/teams/team_1/broadcast",
        expect.any(Object),
      );
    });
  });
});
