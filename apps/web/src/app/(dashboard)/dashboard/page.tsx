import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">ダッシュボード</h1>
        <p className="text-muted-foreground">
          Phase 1: 認証と基盤が有効です。業務機能は今後のフェーズで追加されます。
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>ようこそ</CardTitle>
          <CardDescription>
            左のナビから機能にアクセスできます（Phase 1 ではダッシュボードのみ利用可能）。
          </CardDescription>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          <p>API: ユーザー初期化・プロフィール取得・ヘルスチェックが利用できます。</p>
        </CardContent>
      </Card>
    </div>
  );
}
