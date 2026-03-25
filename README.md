# Mynajob v2 (Phase 1)

このリポジトリは **v1（Nx / Railway / CockroachDB）から分離** した Mynajob v2 です。ルートで `npm install` 後、`README` の手順で API / Web を起動してください。

**リモート作成例（GitHub）**

```bash
cd mynajob-v2
git remote add origin git@github.com:<YOUR_ORG>/mynajob-v2.git
git push -u origin main
```

---

npm workspaces モノレポ。フロントは Next.js（`apps/web`）、API は Cloudflare Workers + Hono（`apps/api`）、DB は Turso（libSQL）+ Drizzle、認証は Supabase Auth。

## 必要環境

- Node.js 22+
- npm 10+
- （任意）Turso CLI、`wrangler`（API 開発・デプロイ）

## セットアップ

```bash
npm install
```

### 環境変数

- Web: [`apps/web/.env.example`](apps/web/.env.example) を `apps/web/.env.local` にコピーして値を設定
- API（ローカル）: [`apps/api/.dev.vars.example`](apps/api/.dev.vars.example) を `apps/api/.dev.vars` にコピー

### データベース（Turso）

スキーマは [`turso/schema.ts`](turso/schema.ts)。マイグレーション生成:

```bash
cd turso && TURSO_DB_URL=file:./local.db npx drizzle-kit generate --config drizzle.config.ts
```

リモート DB へ反映（接続情報は環境変数で指定）:

```bash
npm run db:push
```

## 開発サーバー

別ターミナルで API と Web を起動します。

```bash
# API (デフォルト http://127.0.0.1:8787)
npm run dev:api

# Web (デフォルト http://localhost:3000)
npm run dev:web
```

## Cloudflare Workers（API）のセットアップ

1. [Cloudflare ダッシュボード](https://dash.cloudflare.com) でアカウントを作成（またはログイン）
2. CLI でログイン:
   ```bash
   cd apps/api
   npx wrangler login
   ```
3. 初回デプロイ（プロジェクト名は [`apps/api/wrangler.toml`](apps/api/wrangler.toml) の `name`）:
   ```bash
   npx wrangler deploy
   ```
4. シークレット（本番・プレビューごとに設定）:
   ```bash
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put TURSO_URL
   npx wrangler secret put TURSO_AUTH_TOKEN
   ```
   （Phase 2 以降でレート制限等に使う場合）
   ```bash
   npx wrangler secret put UPSTASH_REDIS_REST_URL
   npx wrangler secret put UPSTASH_REDIS_REST_TOKEN
   ```

ローカルでは `apps/api/.dev.vars` に同じキーを置き、`npm run dev`（`wrangler dev`）で読み込まれます。

## Phase 1 で実装済み

- Supabase Auth（ログイン / 登録 / パスワードリセット）
- Workers API: `GET /health`, `POST /api/v1/users/init`, `GET /api/v1/users/me`
- Web: 認証ページ、ダッシュボードシェル（ヘッダー・サイドバー）

詳細は [`UpdateV2.md`](UpdateV2.md) を参照。
