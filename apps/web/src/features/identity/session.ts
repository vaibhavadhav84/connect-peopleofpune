import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | undefined;
let project: string | undefined;

export function memberClient(url: string, key: string) {
  if (client && project === url) return client;
  // The SDK uses its storage key as a BroadcastChannel name. Keep that channel
  // private to this document while preserving the session across tab reloads.
  const channel = crypto.randomUUID();
  const slot = `people-of-pune:${url}:auth`;
  const storageSlot = (name: string) => slot + name.slice(channel.length);
  const storage = {
    getItem: (name: string) => sessionStorage.getItem(storageSlot(name)),
    setItem: (name: string, value: string) => sessionStorage.setItem(storageSlot(name), value),
    removeItem: (name: string) => sessionStorage.removeItem(storageSlot(name)),
  };
  client = createClient(url, key, {
    auth: { flowType: "pkce", storage, storageKey: channel, detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
  });
  project = url;
  return client;
}

export function clearTabSession(url: string) {
  const slot = `people-of-pune:${url}:auth`;
  for (const key of Object.keys(sessionStorage)) {
    if (key === slot || key.startsWith(`${slot}-`)) sessionStorage.removeItem(key);
  }
}
