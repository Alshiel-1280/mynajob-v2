import type { AppUser } from "@mynajob/shared";
import type { UserRow } from "../../../../turso/schema.js";

export function mapUserRowToAppUser(row: UserRow): AppUser {
  return {
    id: row.id,
    supabaseId: row.supabaseId,
    email: row.email,
    name: row.name,
    role: row.role,
    companyId: row.companyId,
    isActive: row.isActive,
    isDeleted: row.isDeleted,
    deletedAt: row.deletedAt,
    lastLoginAt: row.lastLoginAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
