"use client";

import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useEffect, useState, type FormEvent } from "react";
import { MemberProfile } from "../profiles/member-profile";
import { clearTabSession, memberClient } from "./session";

export function EmailSignIn({ client }: { client: SupabaseClient }) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function sendCode() {
    setBusy(true);
    setMessage("");
    try {
      const address = email.trim();
      const { error } = await client.auth.signInWithOtp({ email: address });
      if (error) throw error;
      setSentTo(address);
      setCode("");
      setMessage("Check your inbox for your sign-in code.");
    } catch {
      setMessage("We couldn’t send a code. Check your email address and try again in a minute.");
    } finally {
      setBusy(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!sentTo) return sendCode();
    setBusy(true);
    setMessage("");
    try {
      const { error } = await client.auth.verifyOtp({ email: sentTo, token: code.trim(), type: "email" });
      if (error) throw error;
    } catch {
      setMessage("That code couldn’t be verified. Check the digits or request another code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel">
      <h1>{sentTo ? "Check your email" : "Member sign-in"}</h1>
      <p className="intro">{sentTo ? <>Enter the code sent to <strong>{sentTo}</strong>.</> : "Use your email to create or open your neighbourhood profile."}</p>
      <form onSubmit={submit}>
        {sentTo ? (
          <label htmlFor="otp">Verification code
            <input id="otp" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]+" required value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        ) : (
          <label htmlFor="email">Email address
            <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        <button className="primary" type="submit" disabled={busy}>{sentTo ? "Verify code" : "Send code"}</button>
      </form>
      {sentTo && (
        <div className="secondary-actions">
          <button type="button" disabled={busy} onClick={sendCode}>Resend code</button>
          <button type="button" disabled={busy} onClick={() => { setSentTo(""); setCode(""); setMessage(""); }}>Change email</button>
        </div>
      )}
      <p className="feedback" role={message.startsWith("That code") || message.startsWith("We couldn’t") ? "alert" : "status"}>{message}</p>
    </section>
  );
}

export function Account({ origin,url, publishableKey }: { origin:string; url: string; publishableKey: string }) {
  const [client, setClient] = useState<SupabaseClient>();
  const [signingOut, setSigningOut] = useState(false);
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    const sdk = memberClient(url, publishableKey);
    setClient(sdk);
    const { data } = sdk.auth.onAuthStateChange((_event, current) => {
      setSession(current);
    });
    return () => data.subscription.unsubscribe();
  }, [url, publishableKey]);

  async function signOut() {
    if (!client) return;
    setSigningOut(true);
    setSession(null);
    const result = await client.auth.signOut({ scope: "local" }).catch(() => ({ error: true }));
    if (result.error) {
      await client.auth.stopAutoRefresh();
      clearTabSession(url);
      window.location.replace("/account");
      return;
    }
    setSigningOut(false);
  }

  if (signingOut) return <p role="status">Signing out…</p>;
  if (!client || session === undefined) return <p role="status">Opening your account…</p>;
  if (session) return <MemberProfile origin={origin} key={session.user.id} client={client} userId={session.user.id} signOut={signOut} />;
  return <EmailSignIn client={client} />;
}
