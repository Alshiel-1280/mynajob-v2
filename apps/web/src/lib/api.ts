import type { AppUser } from "@mynajob/shared";

const base = () => process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8787";

export async function apiFetch(
  path: string,
  init: RequestInit & { accessToken: string },
): Promise<Response> {
  const { accessToken, ...rest } = init;
  const headers = new Headers(rest.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (!headers.has("Content-Type") && rest.body) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(`${base()}${path}`, { ...rest, headers });
}

export async function initAppUser(
  accessToken: string,
  name: string,
): Promise<{ user: AppUser }> {
  const res = await apiFetch("/api/v1/users/init", {
    method: "POST",
    accessToken,
    body: JSON.stringify({ name }),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `初期化に失敗しました (${res.status})`);
  }
  return res.json() as Promise<{ user: AppUser }>;
}

export async function getMe(accessToken: string): Promise<{ user: AppUser }> {
  const res = await apiFetch("/api/v1/users/me", {
    method: "GET",
    accessToken,
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `取得に失敗しました (${res.status})`);
  }
  return res.json() as Promise<{ user: AppUser }>;
}
