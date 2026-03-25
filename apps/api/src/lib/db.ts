import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import type { Bindings } from "../types/env.js";
import * as schema from "../../../../turso/schema.js";

export function createDb(env: Bindings) {
  const client = createClient({
    url: env.TURSO_URL,
    authToken: env.TURSO_AUTH_TOKEN,
  });
  return drizzle(client, { schema });
}
