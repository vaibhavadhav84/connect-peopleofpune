-- Run after migrate deploy as the owner of this dedicated local database.
-- Keep the login separate from the owner that creates tables and applies migrations.
\set ON_ERROR_STOP on
\getenv runtime_password POSTGRES_APP_PASSWORD
BEGIN;
SELECT pg_advisory_xact_lock(hashtextextended('pune_runtime provisioning', 0));
SELECT 'CREATE ROLE pune_runtime LOGIN'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'pune_runtime')
\gexec
ALTER ROLE pune_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
    PASSWORD :'runtime_password';
GRANT USAGE ON SCHEMA pune TO pune_runtime;
GRANT SELECT, INSERT (id), UPDATE (updated_at) ON pune.member TO pune_runtime;
GRANT SELECT, INSERT, UPDATE (display_name, headline, avatar_id, listed, revision)
    ON pune.profile TO pune_runtime;
GRANT SELECT ON pune.member_block TO pune_runtime;
GRANT SELECT, INSERT (lo,hi), UPDATE (state,version,requester,thread) ON pune.pair TO pune_runtime;
GRANT SELECT, INSERT (lo,hi), UPDATE (last_seq,closed_at) ON pune.thread TO pune_runtime;
GRANT SELECT, INSERT (thread,sender,client_id,seq,body) ON pune.message TO pune_runtime;
GRANT INSERT (blocker_id,blocked_id), DELETE ON pune.member_block TO pune_runtime;
GRANT SELECT, INSERT (reporter,target,message_id,client_id,fingerprint,category,details,evidence), UPDATE (status) ON pune.report TO pune_runtime;
GRANT SELECT, INSERT (report_id,moderator,decision,reason) ON pune.case_review TO pune_runtime;
GRANT UPDATE (status) ON pune.member TO pune_runtime;
COMMIT;
