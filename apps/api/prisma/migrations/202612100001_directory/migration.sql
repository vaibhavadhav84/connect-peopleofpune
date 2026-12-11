CREATE INDEX profile_directory_order ON pune.profile (lower(display_name), member_id) WHERE listed;
CREATE TABLE pune.member_block (
    blocker_id uuid REFERENCES pune.member(id) ON DELETE CASCADE,
    blocked_id uuid REFERENCES pune.member(id) ON DELETE CASCADE,
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);
