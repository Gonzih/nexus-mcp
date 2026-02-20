import postgres from "postgres";
import type { Config } from "./config.js";

let sql: postgres.Sql;

export function initDb(config: Config): postgres.Sql {
  sql = postgres(config.databaseUrl, {
    transform: postgres.camel,
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
  });
  return sql;
}

export function getDb(): postgres.Sql {
  if (!sql) throw new Error("Database not initialized — call initDb() first");
  return sql;
}

export default function db(): postgres.Sql {
  return getDb();
}
