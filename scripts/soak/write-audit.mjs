// Runs only against the private cluster created for the test. Counters commit or
// roll back with the audited row and are independent of PostgreSQL's async stats.
export function installWriteAudit(sql) {
  sql(`CREATE TABLE public.soak_audit (rel text, op text, n bigint, PRIMARY KEY(rel,op));
    CREATE FUNCTION public.soak_count() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
    SET search_path=pg_catalog AS $$
    BEGIN
      INSERT INTO public.soak_audit VALUES (TG_TABLE_NAME,TG_OP,1)
        ON CONFLICT(rel,op) DO UPDATE SET n=public.soak_audit.n+1;
      RETURN NULL;
    END $$;
    DO $$ DECLARE t record; BEGIN
      FOR t IN SELECT tablename FROM pg_tables WHERE schemaname='pune' LOOP
        EXECUTE format('CREATE TRIGGER soak_audit AFTER INSERT OR UPDATE OR DELETE ON pune.%I FOR EACH ROW EXECUTE FUNCTION public.soak_count()',t.tablename);
      END LOOP;
    END $$;`);
  return () =>
    JSON.parse(sql(`SELECT coalesce(json_object_agg(rel||'.'||op,n),'{}') FROM public.soak_audit;`));
}
export function statsByOperation(sql) {
  return JSON.parse(
    sql(`SELECT coalesce(json_object_agg(relname||'.'||op,n),'{}')
    FROM pg_stat_user_tables CROSS JOIN LATERAL (VALUES ('INSERT',n_tup_ins),('UPDATE',n_tup_upd),('DELETE',n_tup_del)) ops(op,n)
    WHERE schemaname='pune' AND n>0;`),
  );
}
export function difference(end, start) {
  return Object.fromEntries(
    Object.entries(end)
      .map(([k, n]) => [k, n - (start[k] ?? 0)])
      .filter(([, n]) => n !== 0),
  );
}
