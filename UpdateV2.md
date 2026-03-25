# Mynajob v2 — 最終リアーキテクチャ計画書

## 1. 背景と目的

### 現行 (v1) の課題

| 観点 | 現状 | 課題 |
|------|------|------|
| **インフラ** | Vercel (Web) + Railway (API) + CockroachDB + Upstash Redis | Railway は Node サーバー常時起動でコスト高。CockroachDB のフリー枠の制約大 |
| **コードベース** | Nx モノレポ (Next.js 16 + Hono 4 + Drizzle ORM)、8 共有パッケージ | モノレポの複雑性が開発速度を著しく低下。テスト・lint に 4MB 超のログが発生 |
| **機能** | 28 ページ / 9 API ドメイン / 13 DB テーブル | 仮実装 (マッチング画面モック, Outbox/Idempotency 未接続) が散在。CSV インポートはメモリ内処理 |
| **認証** | Better Auth (email/password) + Redis セッション二重管理 | 独自実装が多く保守負担が大きい |

### v2 のゴール

1. **より小さく始める** — MVP に絞って実動するものを最短で本番化
2. **エッジファースト** — Cloudflare Workers でグローバル低レイテンシ API
3. **コスト最適化** — サーバーレス + 従量課金でアイドルコスト ≈ $0
4. **認証の完全委任** — Supabase Auth により認証基盤の実装・運用コストをゼロに
5. **重処理の分離** — CSV/Excel インポートは Koyeb 東京リージョンの Batch Worker に委任

---

## 2. 新技術スタック

```
┌─────────────────────────────────────────────────────────────┐
│                     ユーザー (ブラウザ)                         │
└─────────────┬───────────────────────────────┬───────────────┘
              │                               │
              ▼                               ▼
┌─────────────────────────┐     ┌─────────────────────────────┐
│   Vercel (Frontend)      │     │  Cloudflare Workers (API)   │
│   Next.js (App Router)   │     │  Hono + Drizzle (libSQL)    │
│   @supabase/ssr          │     │  @supabase/supabase-js      │
│   Tailwind CSS           │────▶│  + Upstash Redis            │
└────────────┬────────────┘     └──────┬──────────────────────┘
             │                         │
             │  ┌──────────────────────┼──────────────────┐
             │  ▼                      ▼                  ▼
             │ ┌──────────┐   ┌─────────────┐    ┌──────────────┐
             │ │Turso (DB) │   │Upstash Redis│    │Cloudflare R2 │
             │ │libSQL/Edge│   │Cache / Rate │    │ファイル保存    │
             │ └──────────┘   └─────────────┘    └──────┬───────┘
             │                                          │
             ▼                                   ┌──────▼───────┐
    ┌─────────────────┐                          │ CF Queues    │
    │ Supabase Auth   │                          │ (メッセージ)  │
    │ (認証 / JWT)     │                          └──────┬───────┘
    │ GoTrue / PKCE   │                                 │
    └─────────────────┘                          ┌──────▼───────┐
                                                 │Koyeb Tokyo   │
                                                 │ Batch Worker │
                                                 │(CSV/Excel等) │
                                                 └──────────────┘
```

### 各コンポーネントの選定理由

| コンポーネント | 選定技術 | 理由 |
|---------------|---------|------|
| **Frontend** | Vercel + Next.js App Router | 既存資産活用。RSC / Server Actions で API 呼び出し最適化 |
| **API** | Cloudflare Workers + Hono | Workers ネイティブ対応。コールドスタートなし。無料 10 万 req/日 |
| **DB** | Turso (libSQL / SQLite) | エッジ低レイテンシ。Embedded Replicas。フリー 9 GB |
| **キャッシュ** | Upstash Redis | Workers 対応 (HTTP ベース)。セッション補助・レート制限・キャッシュ |
| **認証** | **Supabase Auth** | フルマネージド認証基盤。JWT / PKCE / RLS。Next.js + Workers 双方で利用可 |
| **ファイルストレージ** | Cloudflare R2 | S3 互換。エグレス無料 |
| **非同期キュー** | Cloudflare Queues | R2 → Workers 間のイベント駆動 |
| **Batch Worker** | Koyeb Tokyo | 東京リージョンで CPU 集約型処理。Nano $2.7/月 |

---

## 3. 認証設計 (Supabase Auth)

### なぜ Supabase Auth か

| 観点 | Better Auth (v1) | Supabase Auth (v2) |
|------|------------------|---------------------|
| 実装量 | 認証ロジック自前実装 + Redis 二重管理 | ゼロ実装。SDK 呼び出しのみ |
| メール送信 | Resend API 統合を自作 | Supabase 組み込み (カスタム SMTP も可) |
| セッション管理 | Cookie/Bearer 自前パース + Redis キャッシュ | JWT 自動発行。`@supabase/ssr` が Cookie 管理を完全代行 |
| パスワードリセット | 自前実装 | ビルトイン |
| ソーシャルログイン | 未対応 | Google / GitHub 等ワンクリック追加 |
| 運用 | サーバー / DB マイグレーション必要 | Supabase Dashboard で完結 |

### アーキテクチャ

```mermaid
graph TB
    subgraph "Frontend (Vercel)"
        A[Next.js App Router] -->|@supabase/ssr| B[Supabase Client<br/>createBrowserClient]
        A -->|Server Components| C[Supabase Server Client<br/>createServerClient]
        A -->|Middleware| D[セッション refresh<br/>Cookie 更新]
    end

    subgraph "Supabase"
        E[Supabase Auth<br/>GoTrue]
        F[JWT 発行 / 検証]
    end

    subgraph "API (CF Workers)"
        G[Hono Middleware] -->|JWT 検証| H[supabase.auth.getUser]
        H --> I[ルートハンドラ]
    end

    B --> E
    C --> E
    D --> E
    E --> F
    F -->|JWT| G
```

### Next.js 側の実装

```typescript
// lib/supabase/client.ts — ブラウザ用
import { createBrowserClient } from '@supabase/ssr';

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}

// lib/supabase/server.ts — Server Component / Server Action 用
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options)
          );
        },
      },
    }
  );
}

// middleware.ts — セッション refresh
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );
  await supabase.auth.getUser(); // セッション refresh
  return response;
}
```

### Cloudflare Workers 側の JWT 検証

```typescript
// apps/api/src/middleware/auth.ts
import { createClient } from '@supabase/supabase-js';
import type { Context, Next } from 'hono';

export async function authMiddleware(c: Context, next: Next) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return c.json({ error: '認証が必要です' }, 401);
  }

  const token = authHeader.slice(7);
  const supabase = createClient(
    c.env.SUPABASE_URL,
    c.env.SUPABASE_SERVICE_ROLE_KEY
  );

  const { data: { user }, error } = await supabase.auth.getUser(token);
  if (error || !user) {
    return c.json({ error: '無効なトークンです' }, 401);
  }

  // Turso のユーザー情報を取得 (role, company_id 等)
  const dbUser = await getUserBySupabaseId(c.env.DB, user.id);
  if (!dbUser || !dbUser.is_active) {
    return c.json({ error: 'ユーザーが無効です' }, 403);
  }

  c.set('user', dbUser);
  c.set('supabaseUser', user);
  await next();
}
```

### ユーザー管理の分離

| データ | 保存先 | 理由 |
|--------|--------|------|
| 認証情報 (email, password hash, session) | **Supabase Auth** | フルマネージド |
| 業務情報 (role, company_id, name, etc.) | **Turso `users` テーブル** | アプリ固有データ |
| リンク | `users.supabase_id` → Supabase Auth `user.id` | 1:1 マッピング |

### 新規ユーザー登録フロー

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant Web as Next.js
    participant SA as Supabase Auth
    participant API as Workers API
    participant DB as Turso

    U->>Web: サインアップフォーム送信
    Web->>SA: supabase.auth.signUp({ email, password })
    SA-->>Web: { user, session } (JWT)
    Web->>API: POST /api/v1/users/init (Bearer JWT)
    API->>API: JWT 検証 → supabase user.id 取得
    API->>DB: INSERT users (supabase_id, email, name, role)
    API-->>Web: { user: AppUser }
    Web-->>U: ダッシュボードへリダイレクト
```

> [!IMPORTANT]
> サインアップ時に Supabase Auth でアカウント作成後、**Workers API でアプリ用ユーザーレコードを作成** する 2 ステップ。将来的に Supabase Database Webhooks で自動同期も検討可能。

---

## 4. リポジトリ構成

Nx モノレポを廃止 → **npm workspaces ベースのシンプルなモノレポ**

```
mynajob-v2/
├── package.json              # npm workspaces root
├── turso/                    # DB マイグレーション・スキーマ
│   ├── migrations/
│   ├── schema.ts             # Drizzle スキーマ (libSQL)
│   └── drizzle.config.ts
├── packages/
│   └── shared/               # 型定義 + Zod + ユーティリティ
│       ├── src/
│       │   ├── types/        # TypeScript 型 / Zod スキーマ
│       │   ├── validators/   # バリデーション
│       │   └── constants/    # roles, statuses 等の定数
│       └── package.json
├── apps/
│   ├── api/                  # Cloudflare Workers (Hono)
│   │   ├── src/
│   │   │   ├── index.ts
│   │   │   ├── routes/
│   │   │   ├── services/
│   │   │   ├── middleware/   # auth (Supabase JWT), rate-limit
│   │   │   └── lib/          # db, redis, supabase clients
│   │   ├── wrangler.toml
│   │   └── package.json
│   ├── web/                  # Next.js (Vercel)
│   │   ├── src/
│   │   │   ├── app/          # App Router ページ
│   │   │   ├── components/
│   │   │   ├── lib/          # supabase client (browser/server)
│   │   │   └── actions/      # Server Actions
│   │   ├── middleware.ts     # Supabase セッション refresh
│   │   └── package.json
│   └── batch-worker/         # Koyeb (Node.js / Bun)
│       ├── src/
│       │   ├── index.ts
│       │   ├── handlers/     # CSV/Excel 処理
│       │   └── lib/
│       └── package.json
└── .github/workflows/        # CI/CD
```

> [!NOTE]
> v1 の 8 共有パッケージを **`packages/shared` 一つに集約**。`@mynajob/auth` は Supabase Auth 採用により完全不要。

---

## 5. MVP フェーズ計画

### Phase 1 — 認証 + 基盤 (Week 1-2)

| 機能 | 詳細 |
|------|------|
| Supabase プロジェクト作成 | Auth 有効化、メールテンプレート日本語化、リダイレクト URL 設定 |
| 認証 | `@supabase/ssr` でログイン / サインアップ / ログアウト / パスワードリセット |
| ユーザー初期化 API | `POST /api/v1/users/init` — JWT → Turso ユーザーレコード紐付け |
| 会社管理 | シングルテナントで開始。`companies` テーブルは用意 |
| ヘルスチェック | `/health` エンドポイント |
| フロント基盤 | ログイン / サインアップ / ダッシュボードシェル |

### Phase 2 — コア業務 (Week 3-5)

| 機能 | 詳細 |
|------|------|
| 求職者管理 | CRUD + ステータス管理 + 一覧 (ページネーション + フィルタ) |
| 求人管理 | CRUD + ステータス管理 + 一覧 |
| マッチング | スコア計算 API + 結果表示 (v1 アルゴリズム移植) |
| KPI | funnel 集計 (カード表示) |
| キャッシュ | Upstash Redis で一覧キャッシュ |

### Phase 3 — インポート + マルチテナント (Week 6-8)

| 機能 | 詳細 |
|------|------|
| CSV/Excel インポート | R2 アップロード → Queues → Koyeb worker |
| マルチテナント | 親子階層 + RBAC (6 ロール復活) |
| 招待機能 | Supabase `inviteUserByEmail` + カスタムフロー |
| レート制限 | Upstash Redis ベース |

### Phase 4 — 運用強化 (Week 9+)

| 機能 | 詳細 |
|------|------|
| ソーシャルログイン | Google / GitHub (Dashboard で有効化するだけ) |
| 監査ログ | 主要操作の記録 |
| OpenAPI | API ドキュメント |
| E2E テスト | Playwright |

---

## 6. DB 設計 (Turso / libSQL)

### v1 → v2 の変更方針

- CockroachDB (PostgreSQL) → Turso (SQLite)
- `text[]` 配列 → JSON (`TEXT`)、GIN → FTS5 代替、Enum → CHECK 制約
- 認証テーブル (session, account, verification) → **Supabase 側に完全移管**
- ソフトデリート / `version` 楽観的ロック維持

### 主要テーブル

```sql
CREATE TABLE companies (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  parent_id TEXT REFERENCES companies(id),
  is_parent INTEGER NOT NULL DEFAULT 0,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  supabase_id TEXT NOT NULL UNIQUE,  -- Supabase Auth user.id
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'Employee'
    CHECK(role IN ('Admin','Employee')),
  company_id TEXT REFERENCES companies(id),
  is_active INTEGER NOT NULL DEFAULT 1,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  last_login_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE applicants (
  id TEXT PRIMARY KEY,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  email TEXT,
  phone_number TEXT,
  status TEXT NOT NULL DEFAULT 'Applied'
    CHECK(status IN ('Applied','Called','Connected','Suggested',
      'Submitted','Passed','Interviewed','Offered','Joined','Deposited')),
  nationality TEXT, gender TEXT, birthdate TEXT, note TEXT,
  skills TEXT DEFAULT '[]',
  experience_years INTEGER,
  desired_salary INTEGER,
  location_pref TEXT,
  desired_hour TEXT DEFAULT '[]',
  assigned_employee_id TEXT REFERENCES users(id),
  company_id TEXT REFERENCES companies(id),
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(phone_number, email)
);

CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT, location TEXT,
  salary_min INTEGER, salary_max INTEGER,
  status TEXT NOT NULL DEFAULT 'active'
    CHECK(status IN ('active','inactive','filled')),
  required_skills TEXT DEFAULT '[]',
  min_experience INTEGER,
  company_id TEXT REFERENCES companies(id),
  is_deleted INTEGER NOT NULL DEFAULT 0,
  deleted_at TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE matching_results (
  id TEXT PRIMARY KEY,
  applicant_id TEXT NOT NULL REFERENCES applicants(id),
  job_id TEXT NOT NULL REFERENCES jobs(id),
  score REAL NOT NULL,
  breakdown TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(applicant_id, job_id)
);

CREATE TABLE invitations (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL, name TEXT,
  role TEXT NOT NULL,
  company_id TEXT REFERENCES companies(id),
  inviter_id TEXT REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','accepted','expired')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE import_jobs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK(type IN ('applicants','jobs')),
  file_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','processing','completed','failed')),
  total_rows INTEGER,
  success_count INTEGER DEFAULT 0,
  error_count INTEGER DEFAULT 0,
  error_details TEXT DEFAULT '[]',
  requested_by TEXT REFERENCES users(id),
  company_id TEXT REFERENCES companies(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT
);
```

---

## 7. API 設計 (Cloudflare Workers + Hono)

### ミドルウェアチェーン

```
Request → CORS → Rate Limit (Upstash) → Auth (Supabase JWT) → Route Handler → Response
```

### エンドポイント

#### Phase 1

| Method | Path | 説明 | 認証 |
|--------|------|------|------|
| `POST` | `/api/v1/users/init` | Supabase→アプリ Users 紐付け | ✅ |
| `GET` | `/api/v1/users/me` | プロフィール取得 | ✅ |
| `GET` | `/health` | ヘルスチェック | ❌ |

> [!TIP]
> ログイン / サインアップ / パスワードリセット / ログアウトは **すべて Supabase SDK が直接処理** — Workers API にエンドポイント不要。

#### Phase 2

| Method | Path | 説明 |
|--------|------|------|
| `GET/POST/PUT/DELETE` | `/api/v1/applicants[/:id]` | 求職者 CRUD |
| `GET/POST/PUT/DELETE` | `/api/v1/jobs[/:id]` | 求人 CRUD |
| `POST` | `/api/v1/matching/calculate` | マッチング計算 |
| `GET` | `/api/v1/matching/applicants/:id` | 応募者別結果 |
| `GET` | `/api/v1/matching/jobs/:id` | 求人別結果 |
| `GET` | `/api/v1/kpi` | KPI 集計 |

#### Phase 3

| Method | Path | 説明 |
|--------|------|------|
| `POST` | `/api/v1/imports/applicants` | CSV インポート開始 |
| `POST` | `/api/v1/imports/jobs` | Excel インポート開始 |
| `GET` | `/api/v1/imports/:id` | インポート進捗 |
| `GET/POST/PATCH/DELETE` | `/api/v1/companies/*` | 会社 CRUD |
| `POST` | `/api/v1/invitations` | 招待送信 |
| `GET/PATCH` | `/api/v1/users` | ユーザー一覧 / ロール変更 |

---

## 8. 重処理パイプライン (CSV/Excel)

```mermaid
sequenceDiagram
    participant U as ユーザー
    participant Web as Next.js
    participant API as Workers API
    participant R2 as Cloudflare R2
    participant Q as CF Queues
    participant Batch as Koyeb Tokyo
    participant DB as Turso

    U->>Web: CSV/Excel ファイル選択
    Web->>API: POST /api/v1/imports/applicants
    API->>R2: Presigned URL 生成
    API->>DB: import_jobs (pending)
    API-->>Web: { uploadUrl, importJobId }
    Web->>R2: PUT (アップロード)
    Web->>API: POST /api/v1/imports/:id/start
    API->>Q: enqueue { importJobId, fileKey, type }
    API->>DB: ステータス → processing
    Q->>Batch: HTTP webhook
    Batch->>R2: ダウンロード
    Batch->>Batch: パース + バリデーション
    Batch->>DB: バッチ UPSERT (500行ごと)
    Batch->>API: PATCH /imports/:id (completed)
    Note over Web: ポーリングで進捗確認
```

---

## 9. キャッシュ戦略

| レイヤー | 用途 | TTL | 無効化 |
|---------|------|-----|--------|
| Upstash Redis | 一覧 API キャッシュ | 5 分 | CRUD / インポート時にパターン削除 |
| Upstash Redis | レート制限カウンタ | 1 分 | 自動 expire |
| Next.js ISR | 公開ページ | 1 時間 | 手動再検証 |
| Next.js Router Cache | ダッシュボード | 0 (dynamic) | Server Action revalidate |

> [!TIP]
> v1 で Redis が担っていたセッション管理は **Supabase Auth の JWT + Cookie** に完全移行。Redis はデータキャッシュとレート制限のみ。

---

## 10. デプロイメント

### CI/CD

```mermaid
graph LR
    A[Push to main] --> B{変更検出}
    B -->|apps/web| C[Vercel Auto Deploy]
    B -->|apps/api| D[wrangler deploy]
    B -->|apps/batch-worker| E[Koyeb Docker Deploy]
    B -->|turso/| F[drizzle-kit push]
```

### 環境変数

| サービス | 変数 | 設定方法 |
|---------|------|---------|
| **Vercel** | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `API_URL` | Vercel Dashboard |
| **CF Workers** | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TURSO_*`, `UPSTASH_*` | `wrangler secret put` |
| **Koyeb** | `TURSO_*`, `R2_*`, `SERVICE_TOKEN` | Koyeb Dashboard |

### 本番 URL

| サービス | URL |
|---------|-----|
| Frontend | `https://mynajob.com` (Vercel) |
| API | `https://api.mynajob.com` (CF Workers) |
| Batch | `https://batch.mynajob.com` (Koyeb, 内部のみ) |

---

## 11. コスト見積もり (月額)

| サービス | プラン | 月額 |
|---------|--------|------|
| Vercel | Hobby | $0 |
| Cloudflare Workers | Free (10 万 req/日) | $0 |
| Cloudflare R2 | Free (10 GB) | $0 |
| Cloudflare Queues | Free (100 万 msg/月) | $0 |
| Turso | Starter (9 GB) | $0 |
| Upstash Redis | Free (10k cmd/日) | $0 |
| **Supabase** | **Free (5 万 MAU / 1 GB)** | **$0** |
| Koyeb | Nano (Tokyo) | **$2.7** |
| **合計** | | **≈ $2.7/月** |

> [!CAUTION]
> - Vercel Hobby は商用利用不可 → Pro $20/月
> - Supabase Free は 5 万 MAU → Pro $25/月
> - CF Workers は 10 万 req/日超 → Paid $5/月

---

## 12. v1 コード再利用方針

| v1 コンポーネント | v2 方針 |
|------------------|---------|
| Drizzle スキーマ | libSQL 用に書き換え |
| Hono ルート | 構造活用。認証は Supabase JWT に置換 |
| サービス層 | アルゴリズム移植。DB クエリは Turso 用に |
| Next.js ページ | 構造参考にゼロから再構築 |
| **Better Auth** | **完全削除 → Supabase Auth** |
| Redis ユーティリティ | ioredis → `@upstash/redis` |
| **`@mynajob/auth`** | **廃止 (SDK 数行で代替)** |

---

## 13. 開発環境

| サービス | ローカル代替 |
|---------|------------|
| CF Workers | `wrangler dev` |
| Turso | `turso dev` or SQLite ファイル |
| Upstash Redis | ローカル Redis or テスト DB |
| R2 / Queues | `wrangler dev` エミュレート |
| **Supabase Auth** | **`supabase start` (公式 CLI でローカル起動)** |

---

## 14. リスクと対策

| リスク | 対策 |
|--------|------|
| Turso (SQLite) 機能制約 | JSON + CHECK 制約で代替 |
| CF Workers CPU 制限 | 大量バッチ計算は Koyeb に委任 |
| Supabase Auth 障害 | 99.9% SLA。重大時はメンテモード |
| JWT 無効化遅延 | 有効期限 15 分 + `users.is_active` チェック |
| Queues → Koyeb 連携 | リトライ + `import_jobs` でステータス管理 |
| Turso 書き込みスループット | バッチ UPSERT でまとめる |

---

## 15. v1 vs v2 比較サマリー

| 領域 | v1 | v2 | 改善 |
|------|----|----|------|
| FE | Next.js + Justd + Nx | **Next.js + Tailwind** | Nx 除去で簡素化 |
| BE | Hono + Railway (Node) | **Hono + CF Workers** | コールドスタートなし |
| DB | CockroachDB + Drizzle | **Turso + Drizzle** | エッジ読み取り、$0 |
| 認証 | Better Auth + Redis 二重管理 | **Supabase Auth** | **実装量 90% 削減** |
| キャッシュ | ioredis + Upstash (二重) | **Upstash のみ** | シンプル化 |
| ファイル処理 | メモリ内 | **R2 + Queues + Koyeb** | 大ファイル対応 |
| モノレポ | Nx (8 packages) | **npm workspaces (1)** | 管理コスト大幅削減 |
| 月額 | ~$20+ | **≈ $2.7** | **85%+ 削減** |

---

## 16. 次のアクション

1. ✅ 本ドキュメントのレビュー・承認
2. `mynajob-v2` リポジトリ作成 + npm workspaces 初期化
3. **Supabase プロジェクト作成** + Auth 有効化 + メールテンプレート日本語化
4. Turso DB 作成 + Drizzle スキーマ + マイグレーション
5. CF Workers 初期化 (`wrangler init`) + Hono `/health`
6. **Supabase Auth ↔ Workers JWT 検証の PoC**
7. Phase 1 実装開始
