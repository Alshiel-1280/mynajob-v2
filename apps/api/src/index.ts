import { Hono } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { jwtAuth } from "./middleware/jwt.js";
import { requireAppUser } from "./middleware/require-app-user.js";
import { initAppUser } from "./services/users.service.js";
import type { Bindings } from "./types/env.js";
import { userInitBodySchema } from "@mynajob/shared/validators";

const app = new Hono<{ Bindings: Bindings }>();

app.use("*", logger());

app.use(
  "*",
  cors({
    origin: (origin) => origin ?? "http://localhost:3000",
    allowHeaders: ["Authorization", "Content-Type"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  }),
);

app.get("/health", (c) =>
  c.json({
    status: "ok",
    service: "mynajob-api",
    timestamp: new Date().toISOString(),
  }),
);

const v1 = new Hono<{ Bindings: Bindings }>();

v1.post("/users/init", jwtAuth, async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = userInitBodySchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { error: "無効なリクエスト", details: parsed.error.flatten() },
      400,
    );
  }
  const supabaseUser = c.get("supabaseUser");
  const user = await initAppUser(c.env, supabaseUser, parsed.data.name);
  return c.json({ user });
});

v1.get("/users/me", jwtAuth, requireAppUser, (c) => {
  return c.json({ user: c.get("appUser") });
});

app.route("/api/v1", v1);

export default app;
