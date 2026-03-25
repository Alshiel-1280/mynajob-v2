import type { User } from "@supabase/supabase-js";
import type { AppUser } from "@mynajob/shared";

declare module "hono" {
  interface ContextVariableMap {
    supabaseUser: User;
    appUser: AppUser;
  }
}
