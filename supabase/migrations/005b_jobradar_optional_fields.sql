-- Stage 5.1: Unknown companies are stored as an empty string, not invented.
-- Existing jobs and all access controls remain unchanged.
begin;
alter table public.jobs drop constraint if exists jobs_company_check;
alter table public.jobs add constraint jobs_company_check check (length(btrim(company)) <= 240);
commit;
select 'Stage 5.1 optional fields enabled' as result;
