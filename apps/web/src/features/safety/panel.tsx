"use client";
import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { blockPage, caseDetail, casePage } from "@people-of-pune/contracts";
import type { ContactProps } from "../social/contact";
import { memberRequest, MemberError } from "../identity/member-api";
import { BlockControl, ReportControl } from "./controls";
type Props = Omit<ContactProps, "peer">;
export function SafetyPanel({ client, viewer }: Props) {
  const [cursor, setCursor] = useState(""),
    [staff, setStaff] = useState(false);
  const blocks = useQuery({
    queryKey: ["blocks", viewer, cursor],
    queryFn: ({ signal }) =>
      memberRequest(client, viewer, "me/blocks" + (cursor ? "?cursor=" + cursor : ""), blockPage, { signal }),
  });
  return (
    <section>
      <h2>Member safety</h2>
      <h3>Blocked members</h3>
      {blocks.isError ? (
        <p role="alert">{blocks.error.message}</p>
      ) : blocks.data?.items.length === 0 ? (
        <p>No blocked members on this page.</p>
      ) : (
        blocks.data?.items.map((b) => (
          <article key={b.peerId}>
            <p>Member {b.peerId}</p>
            <BlockControl remove peer={b.peerId} client={client} viewer={viewer} />
            <ReportControl peer={b.peerId} client={client} viewer={viewer} />
          </article>
        ))
      )}
      {blocks.data?.nextCursor && (
        <button type="button" onClick={() => setCursor(blocks.data.nextCursor!)}>
          Next blocked members
        </button>
      )}
      {cursor && (
        <button type="button" onClick={() => setCursor("")}>
          First page
        </button>
      )}
      <button type="button" onClick={() => setStaff(!staff)}>
        Moderator review
      </button>
      {staff && <Queue client={client} viewer={viewer} />}
    </section>
  );
}
function Queue({ client, viewer }: Props) {
  const cache = useQueryClient();
  const [cursor, setCursor] = useState(""),
    [status, setStatus] = useState("open"),
    [id, setId] = useState(""),
    [code, setCode] = useState("");
  const queue = useQuery({
    queryKey: ["cases", viewer, status, cursor],
    queryFn: ({ signal }) =>
      memberRequest(
        client,
        viewer,
        `moderation/reports?status=${status}` + (cursor ? "&cursor=" + cursor : ""),
        casePage,
        { signal },
      ),
  });
  const verify = useMutation({
    mutationFn: async () => {
      const factors = await client.auth.mfa.listFactors();
      const factor = factors.data?.totp[0];
      if (!factor) throw new Error("An enrolled moderator authenticator is required.");
      const result = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      if (result.error) throw result.error;
    },
    onSuccess: () => cache.invalidateQueries({ queryKey: ["cases", viewer] }),
  });
  if (queue.isError)
    return (
      <>
        <p role="alert">{queue.error.message}</p>
        {queue.error instanceof MemberError && queue.error.status === 403 && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              verify.mutate();
            }}
          >
            <label>
              Moderator authenticator code
              <input
                autoComplete="one-time-code"
                inputMode="numeric"
                required
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button type="submit">Verify moderator session</button>
            {verify.isError && <p role="alert">{verify.error.message}</p>}
          </form>
        )}
      </>
    );
  return (
    <section>
      <h3>Moderator review</h3>
      <label>
        Case status
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setCursor("");
            setId("");
          }}
        >
          <option>open</option>
          <option>closed</option>
        </select>
      </label>
      {queue.data?.items.length === 0 && <p>No cases on this page.</p>}
      {queue.data?.items.map((r) => (
        <button key={r.id} type="button" onClick={() => setId(r.id)}>
          {r.category} · {r.id}
        </button>
      ))}
      {queue.data?.nextCursor && (
        <button type="button" onClick={() => setCursor(queue.data.nextCursor!)}>
          Next cases
        </button>
      )}
      {cursor && (
        <button type="button" onClick={() => setCursor("")}>
          First cases
        </button>
      )}
      {id && <Case key={id} id={id} viewer={viewer} client={client} />}
    </section>
  );
}
function Case({ client, viewer, id }: Props & { id: string }) {
  const cache = useQueryClient(),
    path = "moderation/reports/" + id;
  const [decision, setDecision] = useState("dismiss"),
    [reason, setReason] = useState("");
  const detail = useQuery({
    queryKey: ["case", viewer, id],
    queryFn: ({ signal }) => memberRequest(client, viewer, path, caseDetail, { signal }),
  });
  const op = useMutation({
    mutationFn: () =>
      memberRequest(client, viewer, path + "/resolution", caseDetail, {
        method: "POST",
        input: { decision, reason },
      }),
    onSettled: () => cache.invalidateQueries(),
  });
  if (detail.isError) return <p role="alert">{detail.error.message}</p>;
  const r = detail.data;
  if (!r) return <p>Loading case…</p>;
  return (
    <article>
      <h4>{r.category}</h4>
      <p>Reported member {r.targetId}</p>
      <p>{r.details}</p>
      <blockquote>
        {"text" in r.evidence ? r.evidence.text : r.evidence.displayName + " · " + r.evidence.headline}
      </blockquote>
      {r.review ? (
        <p>
          {r.review.decision} · {r.review.reason}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            op.mutate();
          }}
        >
          <label>
            Decision
            <select value={decision} onChange={(e) => setDecision(e.target.value)}>
              <option value="dismiss">Dismiss report</option>
              <option value="suspend">Suspend member</option>
            </select>
          </label>
          <label>
            Reason
            <textarea required value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button type="submit" disabled={op.isPending || !reason.trim() || Array.from(reason.trim()).length > 500}>
            Resolve case
          </button>
        </form>
      )}
      {op.isError && <p role="alert">{op.error.message}</p>}
    </article>
  );
}
