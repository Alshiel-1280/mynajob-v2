import { count, eq } from "drizzle-orm";
import type { AppUser } from "@mynajob/shared";
import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import { companies, users } from "../../../../turso/schema.js";
import type { Bindings } from "../types/env.js";
import { createDb } from "../lib/db.js";
import { mapUserRowToAppUser } from "../lib/user-mapper.js";

export const DEFAULT_COMPANY_ID = "00000000-0000-4000-8000-000000000001";
const DEFAULT_COMPANY_NAME = "Default";

export async function getAppUserBySupabaseId(
  env: Bindings,
  supabaseId: string,
): Promise<AppUser | null> {
  const db = createDb(env);
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.supabaseId, supabaseId))
    .limit(1);
  const row = rows[0];
  if (!row || row.isDeleted) return null;
  return mapUserRowToAppUser(row);
}

async function ensureDefaultCompany(env: Bindings): Promise<void> {
  const db = createDb(env);
  await db
    .insert(companies)
    .values({
      id: DEFAULT_COMPANY_ID,
      name: DEFAULT_COMPANY_NAME,
      parentId: null,
      isParent: false,
      isDeleted: false,
      deletedAt: null,
      version: 1,
    })
    .onConflictDoNothing({ target: companies.id });
}

async function countUsers(env: Bindings): Promise<number> {
  const db = createDb(env);
  const result = await db.select({ value: count() }).from(users);
  return result[0]?.value ?? 0;
}

export async function initAppUser(
  env: Bindings,
  supabaseUser: SupabaseAuthUser,
  displayName: string,
): Promise<AppUser> {
  const existing = await getAppUserBySupabaseId(env, supabaseUser.id);
  if (existing) return existing;

  await ensureDefaultCompany(env);

  const email = supabaseUser.email ?? "";
  const total = await countUsers(env);
  const role = total === 0 ? "Admin" : "Employee";

  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const db = createDb(env);
  await db.insert(users).values({
    id,
    supabaseId: supabaseUser.id,
    email,
    name: displayName,
    role,
    companyId: DEFAULT_COMPANY_ID,
    isActive: true,
    isDeleted: false,
    deletedAt: null,
    lastLoginAt: now,
    version: 1,
  });

  const created = await getAppUserBySupabaseId(env, supabaseUser.id);
  if (!created) {
    throw new Error("ユーザー作成に失敗しました");
  }
  return created;
}
