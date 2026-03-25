import type { UserRole } from "../constants/roles.js";

export type AppUser = {
  id: string;
  supabaseId: string;
  email: string;
  name: string;
  role: UserRole;
  companyId: string | null;
  isActive: boolean;
  isDeleted: boolean;
  deletedAt: string | null;
  lastLoginAt: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
};
