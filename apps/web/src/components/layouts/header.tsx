import { Button } from "@/components/ui/button";

export function Header() {
  return (
    <header className="flex h-16 items-center justify-between border-b bg-background px-6">
      <div className="text-lg font-bold">Mynajob</div>
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" type="button">
          通知
        </Button>
      </div>
    </header>
  );
}
