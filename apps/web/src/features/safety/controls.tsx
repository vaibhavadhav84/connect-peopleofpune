"use client";
import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { receipt, category, emptyResponse } from "@people-of-pune/contracts";
import { memberRequest } from "../identity/member-api";
import type { ContactProps } from "../social/contact";

export function BlockControl({ client, viewer, peer, remove = false }: ContactProps & { remove?: boolean }) {
  const cache = useQueryClient();
  const op = useMutation({
    mutationFn: () =>
      memberRequest(client, viewer, "me/blocks/" + peer, emptyResponse, {
        method: remove ? "DELETE" : "PUT",
      }),
    onSuccess: () => cache.invalidateQueries(),
  });
  return (
    <>
      <button type="button" disabled={op.isPending} onClick={() => op.mutate()}>
        {remove ? "Unblock member" : "Block member"}
      </button>
      {op.isError && <p role="alert">{op.error.message}</p>}
    </>
  );
}
export function ReportControl({ client, viewer, peer, messageId }: ContactProps & { messageId?: string }) {
  const [open, setOpen] = useState(false),
    [kind, setKind] = useState("harassment"),
    [details, setDetails] = useState("");
  const key = useRef({ value: "", id: "" });
  const op = useMutation({
    mutationFn: () => {
      const value = JSON.stringify([peer, messageId, kind, details]);
      if (key.current.value !== value) key.current = { value, id: crypto.randomUUID() };
      return memberRequest(client, viewer, "reports", receipt, {
        method: "POST",
        input: { clientReportId: key.current.id, targetId: peer, messageId, category: kind, details },
      });
    },
  });
  if (op.data) return <p role="status">Report received · {op.data.id}</p>;
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {messageId ? "Report message" : "Report member"}
      </button>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            op.mutate();
          }}
        >
          <label>
            Report category
            <select value={kind} onChange={(e) => setKind(e.target.value)}>
              {category.options.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Report details
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} />
          </label>
          <button type="submit" disabled={op.isPending || Array.from(details.trim()).length > 1000}>Submit report</button>
          {op.isError && <p role="alert">{op.error.message}</p>}
        </form>
      )}
    </>
  );
}
