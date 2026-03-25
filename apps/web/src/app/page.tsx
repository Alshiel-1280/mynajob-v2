"use client";

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8">
      <div className="space-y-2 text-center">
        <h1 className="text-3xl font-bold">Mynajob</h1>
        <p className="text-muted-foreground">未来のキャリアを見つけよう</p>
      </div>
      <div className="flex flex-wrap justify-center gap-4">
        <Link href="/login" className={cn(buttonVariants())}>
          ログイン
        </Link>
        <Link href="/register" className={cn(buttonVariants({ variant: "outline" }))}>
          新規登録
        </Link>
      </div>
      <div className="text-center text-sm text-muted-foreground">
        <Link href="/terms" className="hover:underline">
          利用規約
        </Link>
        {" · "}
        <Link href="/privacy-policy" className="hover:underline">
          プライバシー
        </Link>
      </div>
    </div>
  );
}
