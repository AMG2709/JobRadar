begin;
do $$
begin
 if has_table_privilege('authenticated','public.suggested_jobs','insert') or has_table_privilege('authenticated','public.suggested_jobs','update') or has_table_privilege('authenticated','public.discovery_runs','insert') then raise exception 'FAIL: forged discovery write allowed'; end if;
 if has_function_privilege('authenticated','public.jobradar_discovery_targets()','execute') or has_function_privilege('anon','public.jobradar_claim_discovery(uuid)','execute') then raise exception 'FAIL: scheduler RPC exposed'; end if;
 if public.jobradar_claim_discovery('ffffffff-ffff-4fff-8fff-ffffffffffff') then raise exception 'FAIL: unknown member can schedule'; end if;
end $$;
select 'Stage 6 discovery security tests passed' as result;
rollback;
