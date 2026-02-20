import { describe, it, expect, vi, beforeEach } from "vitest";
import * as shadowClient from "../../src/clients/shadow-client.js";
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

describe("shadow-client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe("checkBalance", () => {
    it("returns balance data on success", async () => {
      const data = { sufficient: true, balanceUsd: 100, requestedUsd: 50 };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shadowClient.checkBalance(config, envelope);
      expect(result).toEqual(data);
    });

    it("throws on HTTP error", async () => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: false,
        status: 402,
        text: async () => "Insufficient balance",
      } as Response);

      await expect(
        shadowClient.checkBalance(config, envelope),
      ).rejects.toThrow("shadow");
    });
  });

  describe("debitBalance", () => {
    it("returns debit confirmation", async () => {
      const data = { debited: 10, balanceUsd: 90, spendId: "spn_abc" };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shadowClient.debitBalance(config, envelope);
      expect(result).toEqual(data);
    });
  });

  describe("creditBalance", () => {
    it("returns credit confirmation", async () => {
      const data = { credited: 50, balanceUsd: 150 };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shadowClient.creditBalance(config, envelope);
      expect(result).toEqual(data);
    });
  });

  describe("depositCrypto", () => {
    it("returns deposit info", async () => {
      const data = {
        depositId: "dep_abc",
        depositAddress: "0x" + "a".repeat(40),
        amountUsd: 100,
        status: "pending",
      };
      vi.spyOn(globalThis, "fetch").mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, data }),
      } as Response);

      const result = await shadowClient.depositCrypto(config, envelope);
      expect(result).toEqual(data);
    });
  });
});
