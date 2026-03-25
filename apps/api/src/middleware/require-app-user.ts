import { createMiddleware } from "hono/factory";
import { getAppUserBySupabaseId } from "../services/users.service.js";
import type { Bindings } from "../types/env.js";

export const requireAppUser = createMiddleware<{ Bindings: Bindings }>(async (c, next) => {
  const supabaseUser = c.get("supabaseUser");
  const appUser = await getAppUserBySupabaseId(c.env, supabaseUser.id);
  if (!appUser) {
    return c.json({ error: "ユーザーが未登録です。初期化 API を呼び出してください。" }, 404);
  }
  if (!appUser.isActive) {
    return c.json({ error: "ユーザーが無効です" }, 403);
  }
  c.set("appUser", appUser);
  await next();
});
