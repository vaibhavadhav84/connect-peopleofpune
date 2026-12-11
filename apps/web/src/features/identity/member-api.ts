import { apiError } from "@people-of-pune/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";

export class MemberError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export async function memberRequest<T>(
  client: SupabaseClient, subject: string, path: string, schema: { parse(input: unknown): T },
  options: { method?: "PUT" | "PATCH" | "POST" | "DELETE"; input?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const request = (accessToken: string) => fetch("/api/v1/" + path, {
    method: options.method ?? "GET",
    headers: { Authorization: "Bearer " + accessToken, ...(options.input===undefined?{}:{"Content-Type":"application/json"}) },
    cache: "no-store", credentials: "omit", signal: options.signal,
    body: options.input === undefined ? undefined : JSON.stringify(options.input),
  });
  const { data } = await client.auth.getSession();
  if (data.session?.user.id !== subject) throw new MemberError(401, "Please sign in again.");
  let response = await request(data.session.access_token);
  if (response.status === 401) {
    const { data: refreshed } = await client.auth.refreshSession();
    if (refreshed.session?.user.id === subject) response = await request(refreshed.session.access_token);
  }
  const payload: unknown = response.status===204 ? null : await response.json();
  if (!response.ok) {
    const parsed = apiError.safeParse(payload);
    throw new MemberError(response.status, parsed.success ? parsed.data.error.message : "The member service is unavailable.");
  }
  return schema.parse(payload);
}
