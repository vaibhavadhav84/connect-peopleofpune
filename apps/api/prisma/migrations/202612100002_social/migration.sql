CREATE TABLE pune.pair (
  lo uuid NOT NULL REFERENCES pune.member, hi uuid NOT NULL REFERENCES pune.member,
  state text NOT NULL DEFAULT 'none', version integer NOT NULL DEFAULT 0,
  requester uuid, thread uuid, PRIMARY KEY(lo,hi), CHECK(lo<hi),
  CHECK ((state='none' AND requester IS NULL AND thread IS NULL) OR
         (state='pending' AND requester IS NOT NULL AND requester IN (lo,hi) AND thread IS NULL) OR
         (state='connected' AND requester IS NULL AND thread IS NOT NULL))
);
CREATE INDEX pair_high ON pune.pair(hi,lo);
CREATE TABLE pune.thread (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), lo uuid NOT NULL, hi uuid NOT NULL,
  closed_at timestamptz(3), opened_at timestamptz(3) NOT NULL DEFAULT now(), last_seq bigint NOT NULL DEFAULT 0,
  FOREIGN KEY(lo,hi) REFERENCES pune.pair, UNIQUE(id,lo,hi)
);
CREATE UNIQUE INDEX thread_open_pair ON pune.thread(lo,hi) WHERE closed_at IS NULL;
ALTER TABLE pune.pair ADD FOREIGN KEY(thread,lo,hi) REFERENCES pune.thread(id,lo,hi);
CREATE TABLE pune.message (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), thread uuid NOT NULL REFERENCES pune.thread,
  sender uuid NOT NULL REFERENCES pune.member, client_id uuid NOT NULL,
  seq bigint NOT NULL CHECK(seq>0), body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
  created_at timestamptz(3) NOT NULL DEFAULT now(), UNIQUE(thread,seq), UNIQUE(thread,sender,client_id)
);
