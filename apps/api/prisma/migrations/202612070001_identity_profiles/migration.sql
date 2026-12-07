CREATE SCHEMA IF NOT EXISTS pune;
REVOKE ALL ON SCHEMA pune FROM PUBLIC;

CREATE TABLE pune.member (
    id uuid PRIMARY KEY,
    role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'moderator')),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
    created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pune.profile (
    member_id uuid PRIMARY KEY REFERENCES pune.member(id) ON DELETE CASCADE ON UPDATE CASCADE,
    display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 60 AND btrim(display_name) <> ''),
    headline text NOT NULL DEFAULT '' CHECK (char_length(headline) <= 120),
    avatar_id text NOT NULL CHECK (avatar_id IN ('banyan', 'marigold', 'monsoon')),
    listed boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

REVOKE ALL ON pune.member, pune.profile FROM PUBLIC;
