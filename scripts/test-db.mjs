import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
// Local ephemeral Postgres: mock only Supabase-provided auth/storage tables.
// Live Supabase Storage HTTP and actual Auth sessions are separate checks.
const db=new PGlite();
try{
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create role supabase_auth_admin;
    create schema auth;
    create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,aud text,role text,raw_app_meta_data jsonb,raw_user_meta_data jsonb,created_at timestamptz,updated_at timestamptz);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    grant usage on schema auth to authenticated,anon,service_role;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit integer,allowed_mime_types text[]);
    create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text,owner_id text);
    alter table storage.objects enable row level security;
    grant usage on schema storage to authenticated,anon,service_role;
    grant select,insert,update,delete on storage.objects to authenticated,service_role;
  `);
  for(const file of ["migrations/001_jobradar_schema.sql","tests/002_jobradar_security_tests.sql","migrations/003_jobradar_auth.sql","migrations/004_jobradar_cv.sql","tests/004_jobradar_cv_tests.sql","migrations/005_jobradar_jobs.sql","tests/005_jobradar_jobs_tests.sql","migrations/005b_jobradar_optional_fields.sql","tests/005b_jobradar_optional_fields_tests.sql","migrations/006_jobradar_discovery.sql","tests/006_jobradar_discovery_tests.sql","migrations/008_jobradar_assistant.sql","tests/008_jobradar_assistant_tests.sql"]){
    const output=await db.exec(await readFile(new URL("../supabase/"+file,import.meta.url),"utf8"));
    console.log("PASS",file,output.flatMap(r=>r.rows).filter(r=>r.result).map(r=>r.result).join(""));
  }
}finally{await db.close();}
