begin;
do $$
begin
  insert into public.jobs(title,company,source_type,posting_text,content_hash,created_by)
  values('Test role without company','','text','Test posting without salary',repeat('e',64),null);
  if not exists(select 1 from public.jobs where content_hash=repeat('e',64) and company_key='' and stated_salary is null and contact_email is null) then
    raise exception 'FAIL: optional fields did not save';
  end if;
  begin
    insert into public.jobs(title,company,source_type,posting_text,content_hash,created_by)
    values('Test role',repeat('X',241),'text','Test posting',repeat('d',64),null);
    raise exception 'FAIL: excessively long company allowed';
  exception when check_violation then null;
  end;
  if has_table_privilege('authenticated','public.jobs','insert') then raise exception 'FAIL: unauthorized writes'; end if;
end $$;
select 'Stage 5.1 optional field tests passed' as result;
rollback;
