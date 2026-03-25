"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Button } from "@/components/ui/button";
import { getMe } from "@/lib/api";
import { createClient } from "@/lib/supabase/client";
import type { AppUser } from "@mynajob/shared";
import { cn } from "@/lib/utils";

const nav: { href: string; label: string; phase: "1" | "later" }[] = [
  { href: "/dashboard", label: "ダッシュボード", phase: "1" },
  { href: "/kpi", label: "KPI", phase: "later" },
  { href: "/applicants", label: "求職者", phase: "later" },
  { href: "/jobs", label: "求人", phase: "later" },
  { href: "/matches", label: "マッチング", phase: "later" },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<AppUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createClient();
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const { user } = await getMe(token);
        if (!cancelled) setProfile(user);
      } catch (e) {
        if (!cancelled) {
          toast.error(
            e instanceof Error ? e.message : "プロフィールの取得に失敗しました",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <aside className="flex h-full w-64 flex-col border-r bg-sidebar text-sidebar-foreground">
      <div className="flex flex-1 flex-col gap-1 p-4">
        {nav.map((item) => {
          const enabled = item.phase === "1";
          const active = enabled && pathname === item.href;
          if (!enabled) {
            return (
              <span
                key={item.href}
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "cursor-not-allowed justify-start opacity-50",
                )}
              >
                {item.label}
                <span className="sr-only">（準備中）</span>
              </span>
            );
          }
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                buttonVariants({ variant: "ghost" }),
                "justify-start",
                active && "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </div>
      <div className="mt-auto space-y-4 border-t p-4">
        {profile && (
          <div className="space-y-1 text-sm">
            <div className="font-medium">{profile.name}</div>
            <div className="text-xs text-muted-foreground">{profile.email}</div>
            <div className="text-xs text-muted-foreground">{profile.role}</div>
          </div>
        )}
        <Button
          variant="outline"
          className="w-full justify-start gap-2"
          type="button"
          onClick={() => void handleLogout()}
        >
          <LogOut className="h-4 w-4" />
          ログアウト
        </Button>
      </div>
    </aside>
  );
}
