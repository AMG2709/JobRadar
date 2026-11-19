import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { excerptSchema } from "./cv-schema";

export const regions=[
 {country:"Egypt",domain:"eg",env:"JOOBLE_EG_API_KEY"},
 {country:"United Arab Emirates",domain:"ae",env:"JOOBLE_AE_API_KEY"},
 {country:"Saudi Arabia",domain:"sa",env:"JOOBLE_SA_API_KEY"},
 {country:"Germany",domain:"de",env:"JOOBLE_DE_API_KEY"},
 {country:"United Kingdom",domain:"uk",env:"JOOBLE_UK_API_KEY"}
] as const;
type Region=typeof regions[number];
export type Target={owner_id:string;target_titles:string[];ranked_countries:string[];avoided_companies:string[]};
export type Suggestion={id:string;title:string;company:string;url:string;why_fit:string;score:number|null;country:string;location:string;snippet:string;source:string;salary:string;provider_updated_at:string|null;last_seen_at:string;created_at:string;verified:boolean};
export const configuredRegions=()=>regions.filter(r=>Boolean(process.env[r.env]?.trim())).map(r=>r.country);
const clean=(v:unknown,max=500)=>typeof v==="string"?v.replace(/<[^>]*>/g," ").replace(/&nbsp;|&amp;|&quot;|&#39;/g,x=>({"&nbsp;":" ","&amp;":"&","&quot;":'"',"&#39;":"'"}[x]??" ")).replace(/\s+/g," ").trim().slice(0,max):"";
const words=(v:string)=>new Set(v.toLowerCase().match(/[a-z0-9+#]{2,}/g)?.filter(w=>!["and","with","the","for","in","of","to","a","an","job","jobs","work","from","at","as","is","on","or","by","we","you","are"].includes(w))??[]);
const generic=new Set(["engineer","manager","senior","lead","specialist","analyst","technical","support","operations","network","project","management"]);
export function matchListing(title:string,snippet:string,targetTitles:string[],cvText:string){
 const t=words(title),s=words(snippet),cv=words(cvText);
 const roles=targetTitles.map(role=>({role,terms:[...words(role)]})).filter(r=>r.terms.length);
 const ranked=roles.map(r=>({...r,hits:r.terms.filter(w=>t.has(w)),context:r.terms.filter(w=>s.has(w))})).filter(r=>r.hits.length>0&&(r.hits.some(w=>!generic.has(w))||r.terms.length>=2&&r.hits.length===r.terms.length));
 ranked.sort((a,b)=>(b.hits.length/b.terms.length)-(a.hits.length/a.terms.length));
 const best=ranked[0];if(!best)return null;
 const overlap=[...new Set([...t,...s])].filter(w=>!generic.has(w)&&cv.has(w)).slice(0,8);
 const score=Math.round(Math.min(10,7*best.hits.length/best.terms.length+Math.min(2,best.context.length*.5)+Math.min(1,overlap.length*.25))*10)/10;
 return {score,why_fit:`Target title: ${best.role}. Title matches: ${best.hits.join(", ")}.${overlap.length?" Approved CV keywords also found: "+overlap.join(", ")+".":""} Preliminary relevance only; verify full posting.`};
}
export function listingUrl(raw:unknown,region:Region){
 if(typeof raw!=="string"||raw.length>2048)return null;
 try{const u=new URL(raw);if(u.protocol!=="https:"||u.username||u.password||u.port||u.hostname!==region.domain+".jooble.org"||!/^\/jdp\//i.test(u.pathname))return null;u.hash="";u.search="";return u.toString();}catch{return null;}
}
export function selectMarkets(target:Target){
 const desired=target.ranked_countries.map(c=>c.toLowerCase());
 return regions.filter(r=>process.env[r.env]?.trim()&&(r.country==="Egypt"||desired.includes(r.country.toLowerCase())||(["Germany","United Kingdom"].includes(r.country)&&desired.includes("europe"))));
}
const payload=z.object({jobs:z.array(z.record(z.string(),z.unknown())).max(300)});
async function regionSearch(region:Region,query:string){
 const key=process.env[region.env]?.trim();
 if(!key)return [];
 const r=await fetch(`https://${region.domain}.jooble.org/api/${encodeURIComponent(key)}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({keywords:query,location:region.country,page:1,ResultOnPage:20,companysearch:false}),signal:AbortSignal.timeout(12000),redirect:"error",cache:"no-store"});
 if(!r.ok)throw new Error(`source_${r.status}`);
 return payload.parse(await r.json()).jobs;
}
export function normalizeListings(raw:Record<string,unknown>[],region:Region,target:Target,cvText:string,now:Date){
 return raw.flatMap(v=>{
  const title=clean(v.title,240),company=clean(v.company,240),url=listingUrl(v.link,region);
  const snippet=clean(v.snippet,5000),location=clean(v.location,300),source=clean(v.source,200)||"Jooble",salary=clean(v.salary,300);
  const updated=typeof v.updated==="string"?Date.parse(v.updated):NaN;
  // Provider update is not the original posting date. Skip clearly stale listings.
  if(!title||!url||!snippet||!Number.isFinite(updated)||updated<now.getTime()-14*86400000||updated>now.getTime()+86400000)return [];
  if(target.avoided_companies.some(c=>clean(c,240).toLowerCase()===company.toLowerCase()&&Boolean(company)))return [];
  const fit=matchListing(title,snippet,target.target_titles,cvText);if(!fit)return [];
  return [{owner_id:target.owner_id,title,company,url,why_fit:fit.why_fit,score:fit.score,country:region.country,location,snippet,source,salary,provider_updated_at:new Date(updated).toISOString(),last_seen_at:now.toISOString(),verified:false}];
 });
}
// Read-only chat search: use the existing regional keys, not a new provider or a CV upload.
// At most six concurrent searches; no changes to shared jobs or scheduled discovery preferences.
export async function searchChatJobs(target:Target,cvText:string,explicitMarkets:string[]=[],now=new Date()){
 const roles=[...new Set(target.target_titles.map(t=>clean(t,120)).filter(Boolean))].slice(0,3);
 const wanted=explicitMarkets.length?explicitMarkets:target.ranked_countries;
 const requested=explicitMarkets.length?regions.filter(r=>wanted.includes(r.country)||(wanted.includes("Europe")&&["Germany","United Kingdom"].includes(r.country))):regions.filter(r=>r.country==="Egypt"||wanted.includes(r.country)||(wanted.some(c=>c.toLowerCase()==="europe")&&["Germany","United Kingdom"].includes(r.country)));
 const markets=requested.filter(r=>process.env[r.env]?.trim());
 const unavailable=requested.filter(r=>!process.env[r.env]?.trim()).map(r=>r.country);
 const tasks=roles.flatMap(query=>markets.map(region=>({query,region}))).slice(0,6);
 const responses=await Promise.allSettled(tasks.map(async ({query,region})=>normalizeListings(await regionSearch(region,query),region,{...target,target_titles:roles},cvText,now)));
 const successful=responses.filter(r=>r.status==="fulfilled");
 const unique=new Map(successful.flatMap(r=>r.value).map(row=>[row.url,row]));
 const ordered=[...unique.values()].sort((a,b)=>b.score-a.score);
 // Prefer home market without excluding explicitly requested foreign markets.
 const egypt=ordered.filter(r=>r.country==="Egypt"),abroad=ordered.filter(r=>r.country!=="Egypt");
 const listings=explicitMarkets.length===1?ordered.slice(0,6):[...egypt.slice(0,3),...abroad.slice(0,3),...egypt.slice(3),...abroad.slice(3)].slice(0,6);
 return {roles,markets:[...new Set(tasks.map(t=>t.region.country))],unavailable,successful:successful.length,failed:responses.length-successful.length,listings};
}
export async function runDiscovery(admin:SupabaseClient,target:Target){
 const markets=selectMarkets(target);if(!markets.length)return {state:"unconfigured",count:0,message:"Configure at least one regional Jooble key."};
 const claim=await admin.rpc("jobradar_claim_discovery",{p_owner:target.owner_id});
 if(claim.error)throw new Error("claim_failed");
 if(!claim.data)return {state:"cooldown",count:0,message:"Search already ran recently. Try again after six hours."};
 let state="failed",count=0,message="Search failed. Try again later.";
 try{
  const docs=await admin.from("cv_documents").select("ai_excerpt").eq("owner_id",target.owner_id).eq("active",true).eq("upload_state","ready").not("ai_approved_at","is",null);
  const cvText=docs.error?"":(docs.data??[]).flatMap(d=>{const p=excerptSchema.safeParse(d.ai_excerpt);return p.success?p.data.map(l=>l.text):[];}).join(" ");
  const queries=[...new Set(target.target_titles.map(t=>clean(t,120)).filter(Boolean))].slice(0,6);
  if(!queries.length){message="Set your target job titles in Settings first.";return {state,count,message};}
  const now=new Date(),batches=await Promise.allSettled(markets.map(async region=>{
   const results=await Promise.allSettled(queries.map(query=>regionSearch(region,query)));
   const fulfilled=results.filter(r=>r.status==="fulfilled");
   return {rows:normalizeListings(fulfilled.flatMap(r=>r.value),region,target,cvText,now),failed:results.length-fulfilled.length,successful:fulfilled.length};
  }));
  const results=batches.flatMap(b=>b.status==="fulfilled"?[b.value]:[]);
  const unique=new Map(results.flatMap(r=>r.rows).map(row=>[row.url,row]));
  const ordered=[...unique.values()].sort((a,b)=>b.score-a.score);
  const rows=[...ordered.filter(r=>r.country==="Egypt").slice(0,50),...ordered.filter(r=>r.country!=="Egypt").slice(0,50)];
  // Only service role can write, so owner-scoped results never appear for another user.
  if(rows.length){const save=await admin.from("suggested_jobs").upsert(rows,{onConflict:"owner_id,url"});if(save.error)throw new Error("save_failed");}
  count=rows.length;
  const success=results.reduce((n,r)=>n+r.successful,0),failed=results.reduce((n,r)=>n+r.failed,0);
  state=success?(failed||results.length!==markets.length?"partial":"completed"):"failed";
  message=state==="failed"?"Source unavailable or key rejected. Check regional key and quota.":`${count} matching listings refreshed.${state==="partial"?" Some source requests failed.":""}`;
  return {state,count,message};
 }catch{return {state,count,message};}
 finally{await admin.from("discovery_runs").update({state,finished_at:new Date().toISOString(),result_count:count,message}).eq("owner_id",target.owner_id);}
}
