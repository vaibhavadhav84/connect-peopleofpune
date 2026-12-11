"use client";

import {
  avatarCatalogue, me, myProfile, onboardingInput, type OnboardingInput, type Profile,
} from "@people-of-pune/contracts";
import { SafetyPanel } from "../safety/panel";
import { useSocialUpdates,Connections } from "../social/connections";
import { Directory } from "../people/directory";
import Image from "next/image";
import type { SupabaseClient } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { MemberError, memberRequest } from "../identity/member-api";

type Props = { origin:string; client: SupabaseClient; userId: string; signOut: () => Promise<void> };
type Avatar = { id: Profile["avatarId"]; label: string; previewUrl: string };

export function MemberProfile(props: Props) {
  const [cache] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  useEffect(() => () => { cache.clear(); }, [cache]);
  return <QueryClientProvider client={cache}><ProfileScreen {...props} /></QueryClientProvider>;
}

function ProfileScreen({ origin,client, userId, signOut }: Props) {
  const cache = useQueryClient();
  const meKey = ["me", userId];
  const member = useQuery({
    queryKey: meKey,
    queryFn: ({ signal }) => memberRequest(client, userId, "me", me, { signal }),
  });
  const avatars = useQuery({
    queryKey: ["avatars", userId],
    queryFn: ({ signal }) => memberRequest(client, userId, "avatars", avatarCatalogue, { signal }),
  });
  const [accessLost, setAccessLost] = useState(false);
  const [connectionsOpen,setConnectionsOpen]=useState(false);
  useSocialUpdates(client,userId,origin,member.data?.onboarding==="complete");
  const [safety,setSafety]=useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [notice, setNotice] = useState("");

  async function save(input: OnboardingInput, revision?: number) {
    const editing = revision !== undefined;
    try {
      const saved = await memberRequest(client, userId, editing ? "me/profile" : "me/onboarding", myProfile, {
        method: editing ? "PATCH" : "PUT",
        input: editing ? { ...input, expectedRevision: revision } : input,
      });
      cache.setQueryData(meKey, { onboarding: "complete", profile: saved });
      setNotice("Profile saved.");
      return saved;
    } catch (error) {
      if (error instanceof MemberError && (error.status === 401 || error.status === 403)) {
        setAccessLost(true);
        cache.clear();
      }
      throw error;
    }
  }

  return (
    <section className="panel">
      <div className="panel-heading">
        <h1>{member.data?.onboarding === "pending" ? "Create your profile" : "Your profile"}</h1>
        <button className="text-button" type="button" onClick={signOut}>Sign out</button>
      </div>
      {accessLost || member.isError || avatars.isError ? (
        <div>
          <p role="alert">Your profile is unavailable. Try again or sign in with an active account.</p>
          <button type="button" className="text-button" onClick={() => { setAccessLost(false); void member.refetch(); void avatars.refetch(); }}>Try again</button>
        </div>
      ) : !member.data || !avatars.data ? <p role="status">Loading profile…</p> : (
        <ProfileForm
          key={member.data.onboarding}
          profile={member.data.profile}
          avatars={avatars.data.items}
          save={save}
          reload={async () => {
            const refreshed = await member.refetch({ throwOnError: true });
            return refreshed.data?.profile ?? null;
          }}
          clearNotice={() => setNotice("")}
        />
      )}
      <p className="feedback" role="status">{notice}</p>
      {member.data?.onboarding === "complete" && !accessLost && !member.isError && <>
        <a className="text-button" href="/hinjewadi">Explore Hinjewadi</a>
        <button type="button" className="text-button" aria-expanded={directoryOpen} onClick={() => setDirectoryOpen(!directoryOpen)}>People directory</button>
        <button type="button" className="text-button" aria-expanded={connectionsOpen} onClick={()=>setConnectionsOpen(!connectionsOpen)}>Connections and messages</button>
        <button type="button" className="text-button" aria-expanded={safety} onClick={()=>setSafety(!safety)}>Member safety</button>
        {safety && <SafetyPanel client={client} viewer={userId}/>}
        {connectionsOpen && <Connections origin={origin} client={client} viewer={userId}/>}
        {directoryOpen && <Directory client={client} userId={userId} />}
      </>}
    </section>
  );
}

function ProfileForm({ profile, avatars, save, reload, clearNotice }: {
  profile: Profile | null; avatars: Avatar[];
  save: (input: OnboardingInput, revision?: number) => Promise<Profile>;
  reload: () => Promise<Profile | null>; clearNotice: () => void;
}) {
  const [draft, setDraft] = useState<OnboardingInput>(profile ?? {
    displayName: "", headline: "", avatarId: avatars[0]?.id ?? "banyan", listed: false,
  });
  const [revision, setRevision] = useState(profile?.revision);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const stale = conflict || profile?.revision !== revision;

  function edit(input: Partial<OnboardingInput>) {
    clearNotice();
    setError("");
    setDraft((previous) => ({ ...previous, ...input }));
  }
  function apply(saved: Profile) {
    setDraft({ displayName: saved.displayName, headline: saved.headline, avatarId: saved.avatarId, listed: saved.listed });
    setRevision(saved.revision);
    setConflict(false);
  }
  async function loadLatest() {
    clearNotice();
    setBusy(true);
    try {
      const saved = await reload();
      if (saved) apply(saved);
      setError("");
    } catch { setError("Couldn’t load the latest profile. Please try again."); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearNotice();
    const parsed = onboardingInput.safeParse({
      displayName: draft.displayName, headline: draft.headline, avatarId: draft.avatarId, listed: draft.listed,
    });
    if (!parsed.success) {
      setError("Enter a name of 1–60 characters, a headline of up to 120 characters and a listed avatar.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      apply(await save(parsed.data, revision));
    } catch (e) {
      if (e instanceof MemberError && e.status === 409) setConflict(true);
      else setError(e instanceof MemberError ? e.message : "Couldn’t save your profile. Please try again.");
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="avatar-fieldset">
        <legend>Choose your avatar</legend>
        <div className="avatar-options">
          {avatars.map((avatar) => (
            <label key={avatar.id} className="avatar-choice">
              <input type="radio" name="avatar" checked={draft.avatarId === avatar.id} onChange={() => edit({ avatarId: avatar.id })} />
              <span className="avatar-tile">
                <Image unoptimized src={avatar.previewUrl} width="128" height="128" alt="" />
                <span>{avatar.label}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="display-name">Display name
        <input id="display-name" autoComplete="nickname" required disabled={busy} value={draft.displayName} onChange={(e) => edit({ displayName: e.target.value })} />
      </label>
      <label htmlFor="headline">Headline
        <input id="headline" disabled={busy} value={draft.headline ?? ""} placeholder="What do you do?" onChange={(e) => edit({ headline: e.target.value })} />
      </label>
      <label className="check-field"><input type="checkbox" aria-describedby="directory-visibility" checked={draft.listed ?? false} disabled={busy} onChange={(e) => edit({ listed: e.target.checked })} />
        List me in the people directory
      </label>
      <p id="directory-visibility" className="text-sm">Listing is optional. When the neighbourhood opens, people you meet there can see your profile even if you leave this unchecked.</p>
      {stale && <div role="alert" className="conflict">
        Your profile changed elsewhere. Reload the saved version before editing again.
        <button type="button" className="text-button" disabled={busy} onClick={loadLatest}>Reload saved profile</button>
      </div>}
      {error && <p role="alert" className="feedback">{error}</p>}
      <button className="primary" type="submit" disabled={busy || stale}>{profile ? "Save changes" : "Create profile"}</button>
    </form>
  );
}
