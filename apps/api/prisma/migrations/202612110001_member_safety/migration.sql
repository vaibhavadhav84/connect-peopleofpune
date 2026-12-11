ALTER TABLE pune.member_block ADD COLUMN created_at timestamptz(3) NOT NULL DEFAULT now();
CREATE INDEX block_owner_order ON pune.member_block(blocker_id,created_at DESC,blocked_id DESC);
CREATE TABLE pune.report (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter uuid NOT NULL REFERENCES pune.member,
 target uuid NOT NULL REFERENCES pune.member, message_id uuid REFERENCES pune.message ON DELETE SET NULL,
 client_id uuid NOT NULL, fingerprint text NOT NULL, category text NOT NULL CHECK(category IN ('spam','harassment','impersonation','other')),
 details text NOT NULL CHECK(length(details)<=1000), evidence jsonb NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','closed')),
 UNIQUE(reporter,client_id), CHECK(reporter<>target)
);
CREATE INDEX report_queue ON pune.report(status,created_at,id);
CREATE TABLE pune.case_review (
 report_id uuid PRIMARY KEY REFERENCES pune.report, moderator uuid NOT NULL REFERENCES pune.member,
 decision text NOT NULL CHECK(decision IN ('dismiss','suspend')), reason text NOT NULL CHECK(length(reason) BETWEEN 1 AND 500),
 decided_at timestamptz(3) NOT NULL DEFAULT now()
);
