import { describe, it, expect, vi, beforeEach } from "vitest";
import * as idClient from "../../src/clients/id-client.js";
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

describe("id-client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("getIdentity", () => {
    it("returns identity info on success", async () => {
      const mockData = {
        identity_id: "id_abc",
        name: "agent-1",
        kid: "kid_abc",
        trust_score: 50,
        created_at: "2026-01-01T00:00:00Z",
      };

      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: mockData }),
      } as Response);

      const result = await idClient.getIdentity(config, "id_abc");
      expect(result).toEqual(mockData);
    });

    it("returns null on 404", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 404,
      } as Response);

      const result = await idClient.getIdentity(config, "id_nonexistent");
      expect(result).toBeNull();
    });

    it("returns null on network error", async () => {
      vi.spyOn(globalThis, "fetch").mockRejectedValue(
        new Error("Connection refused"),
      );

      const result = await idClient.getIdentity(config, "id_abc");
      expect(result).toBeNull();
    });

    it("returns null on unsuccessful response", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: false }),
      } as Response);

      const result = await idClient.getIdentity(config, "id_abc");
      expect(result).toBeNull();
    });
  });

  describe("sendMessage", () => {
    it("returns messageId on success", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: { messageId: "msg_123" },
        }),
      } as Response);

      const result = await idClient.sendMessage(config, {
        payload: { to: "id_bob", content: "hello" },
        signature: "sig",
        kid: "kid_abc",
        timestamp: "2026-01-01T00:00:00Z",
        nonce: "nonce",
      });

      expect(result).toEqual({ messageId: "msg_123" });
    });

    it("returns null on failure", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 500,
      } as Response);

      const result = await idClient.sendMessage(config, {
        payload: {},
        signature: "",
        kid: "",
        timestamp: "",
        nonce: "",
      });

      expect(result).toBeNull();
    });
  });

  describe("getInbox", () => {
    it("returns messages array", async () => {
      const messages = [
        {
          id: "msg_1",
          from_identity_id: "id_alice",
          from_name: "Alice",
          to_identity_id: "id_bob",
          content: "Hello Bob",
          created_at: "2026-01-01T00:00:00Z",
        },
      ];

      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data: { messages } }),
      } as Response);

      const result = await idClient.getInbox(config, {
        payload: {},
        signature: "",
        kid: "",
        timestamp: "",
        nonce: "",
      });

      expect(result).toEqual(messages);
      expect(result).toHaveLength(1);
    });

    it("returns empty array on error", async () => {
      vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("timeout"));

      const result = await idClient.getInbox(config, {
        payload: {},
        signature: "",
        kid: "",
        timestamp: "",
        nonce: "",
      });

      expect(result).toEqual([]);
    });
  });
});
