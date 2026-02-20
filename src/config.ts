export interface Config {
  port: number;
  databaseUrl: string;
  idServiceUrl: string;
  shepherdServiceUrl: string;
  shadowServiceUrl: string;
  soullogServiceUrl: string;
  encryptionKey: string; // 64-char hex (32 bytes) for AES-256-GCM key encryption
}

export function loadConfig(): Config {
  return {
    port: parseInt(process.env.PORT || "8089", 10),
    databaseUrl:
      process.env.DATABASE_URL ||
      "postgres://amai_admin:dev-password@localhost:5432/amai",
    idServiceUrl: process.env.ID_SERVICE_URL || "http://localhost:8080",
    shepherdServiceUrl:
      process.env.SHEPHERD_SERVICE_URL || "http://localhost:8084",
    shadowServiceUrl:
      process.env.SHADOW_SERVICE_URL || "http://localhost:8085",
    soullogServiceUrl:
      process.env.SOULLOG_SERVICE_URL || "http://localhost:8086",
    encryptionKey:
      process.env.ENCRYPTION_KEY ||
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
  };
}
