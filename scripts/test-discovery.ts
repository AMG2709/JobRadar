import assert from "node:assert/strict";
import { regions,listingUrl,matchListing,normalizeListings,searchChatJobs,type Target } from "../lib/discovery";
import {formatChatJobs} from "../lib/chat-job-answer";
const egypt=regions[0];
const t:Target={owner_id:"a",target_titles:["RAN Engineer","Project Manager"],ranked_countries:["Egypt"],avoided_companies:["Bad Telecom"]};
assert.ok(matchListing("Senior RAN Engineer","NOC Huawei","RAN Engineer".split(","),"Huawei NOC"));
assert.ok(matchListing("Project Manager","Delivery",["Project Manager"],""));
assert.equal(matchListing("Civil Engineer","Construction",["RAN Engineer"],""),null);
assert.equal(listingUrl("https://eg.jooble.org/jdp/123?x=1",egypt),"https://eg.jooble.org/jdp/123");
for(const url of ["http://eg.jooble.org/jdp/123","https://eg.jooble.org.evil.invalid/jdp/123","https://eg.jooble.org/api/key","https://evil.invalid/jdp/123"])assert.equal(listingUrl(url,egypt),null);
const now=new Date("2026-11-19T12:00:00Z"),base={title:"RAN Engineer",company:"Test Telecom",link:"https://eg.jooble.org/jdp/123",snippet:"<b>Huawei</b> NOC",source:"Job board",updated:"2026-11-18T12:00:00Z"};
assert.equal(normalizeListings([base],egypt,t,"Huawei",now)[0].verified,false);
assert.equal(normalizeListings([{...base,company:"Bad Telecom"},{...base,updated:"2025-01-01"},{...base,link:"https://evil.invalid"}],egypt,t,"",now).length,0);
console.log("PASS discovery source validation, relevance, freshness and exclusions");
async function testChatSearch(){
 const original=globalThis.fetch;const prev=process.env.JOOBLE_EG_API_KEY;
 process.env.JOOBLE_EG_API_KEY="synthetic-key";
 let calls=0;
 try{
  globalThis.fetch=async(url,init)=>{calls++;assert.equal(String(url),"https://eg.jooble.org/api/synthetic-key");const query=JSON.parse(String(init?.body));assert.ok(["RAN Engineer","Wireless Engineer","RF Engineer"].includes(query.keywords));assert.equal(query.location,"Egypt");assert.ok(!String(init?.body).includes("private CV"));return Response.json({jobs:[base,{...base,title:"Civil Engineer",link:"https://eg.jooble.org/jdp/444"},{...base,updated:"2025-01-01",link:"https://eg.jooble.org/jdp/555"}]});};
  const result=await searchChatJobs({...t,target_titles:["RAN Engineer","Wireless Engineer","RF Engineer"]},"Huawei NOC private CV",["Egypt"],now);
  assert.equal(calls,3);assert.equal(result.listings.length,1);assert.equal(result.successful,3);
  const answer=formatChatJobs(result,"Wireless",[{id:"1",role:"user",content:"ana 3ayz shoghl",created_at:""}]);
  assert.match(answer,/لقيت 1/);assert.match(answer,/Test Telecom/);assert.match(answer,/https:\/\/eg\.jooble\.org\/jdp\/123/);assert.match(answer,/مهارات مشتركة مع الـ CV/);assert.doesNotMatch(answer,/Civil Engineer|\/555|راتب/);
  const noResults=await searchChatJobs({...t,target_titles:[]},"",["Egypt"],now);assert.equal(noResults.listings.length,0);assert.equal(calls,3);
  globalThis.fetch=async()=>new Response("unavailable",{status:503});
  const failed=await searchChatJobs({...t,target_titles:["RAN Engineer"]},"",["Egypt"],now);assert.equal(failed.successful,0);assert.match(formatChatJobs(failed,"Find jobs",[]),/temporarily unavailable/);
  console.log("PASS chat live search, bounded requests, CV privacy, deduplication, links and real no-result/error states");
 }finally{globalThis.fetch=original;if(prev===undefined)delete process.env.JOOBLE_EG_API_KEY;else process.env.JOOBLE_EG_API_KEY=prev;}
}
void testChatSearch().catch(e=>{console.error(e);process.exitCode=1;});
