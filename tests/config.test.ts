import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { loadConfig } from "../src/config.js";

describe("config", () => {
  const originalEnv = { ...process.env };

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("loads defaults when no env vars set", () => {
    delete process.env.PORT;
    delete process.env.DATABASE_URL;
    delete process.env.ID_SERVICE_URL;
    delete process.env.SHEPHERD_SERVICE_URL;
    delete process.env.SHADOW_SERVICE_URL;
    delete process.env.SOULLOG_SERVICE_URL;
    delete process.env.ENCRYPTION_KEY;

    const config = loadConfig();

    expect(config.port).toBe(8089);
    expect(config.databaseUrl).toContain("localhost:5432");
    expect(config.idServiceUrl).toBe("http://localhost:8080");
    expect(config.shepherdServiceUrl).toBe("http://localhost:8084");
    expect(config.shadowServiceUrl).toBe("http://localhost:8085");
    expect(config.soullogServiceUrl).toBe("http://localhost:8086");
    expect(config.encryptionKey).toHaveLength(64);
  });

  it("reads PORT from env", () => {
    process.env.PORT = "9000";
    const config = loadConfig();
    expect(config.port).toBe(9000);
  });

  it("reads DATABASE_URL from env", () => {
    process.env.DATABASE_URL = "postgres://user:pass@db:5432/test";
    const config = loadConfig();
    expect(config.databaseUrl).toBe("postgres://user:pass@db:5432/test");
  });

  it("reads all service URLs from env", () => {
    process.env.ID_SERVICE_URL = "http://id:8080";
    process.env.SHEPHERD_SERVICE_URL = "http://shepherd:8084";
    process.env.SHADOW_SERVICE_URL = "http://shadow:8085";
    process.env.SOULLOG_SERVICE_URL = "http://soullog:8086";

    const config = loadConfig();
    expect(config.idServiceUrl).toBe("http://id:8080");
    expect(config.shepherdServiceUrl).toBe("http://shepherd:8084");
    expect(config.shadowServiceUrl).toBe("http://shadow:8085");
    expect(config.soullogServiceUrl).toBe("http://soullog:8086");
  });

  it("reads ENCRYPTION_KEY from env", () => {
    process.env.ENCRYPTION_KEY = "a".repeat(64);
    const config = loadConfig();
    expect(config.encryptionKey).toBe("a".repeat(64));
  });
});
