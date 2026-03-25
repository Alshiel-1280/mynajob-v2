import { createMiddleware } from "hono/factory";
import { createSupabaseAdmin } from "../lib/supabase.js";
import type { Bindings } from "../types/env.js";

export const jwtAuth = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const authHeader = c.req.header("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return c.json({ error: "認証が必要です" }, 401);
  }
  const token = authHeader.slice(7);
  const supabase = createSupabaseAdmin(c.env);
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) {
    return c.json({ error: "無効なトークンです" }, 401);
  }
  c.set("supabaseUser", user);
  await next();
});
