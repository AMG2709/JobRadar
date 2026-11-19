import assert from "node:assert/strict";
import { extractPdf } from "../lib/pdf-text";
import { cvLines, cvActionSchema, looksSensitive, MAX_PDF, safeReplacement } from "../lib/cv-schema";
import { generateReview, validateReview, GeminiError } from "../lib/gemini";
import { sameOrigin } from "../lib/auth/forms";
import { appOrigin } from "../lib/supabase/config";
import { NextRequest } from "next/server";
// Synthetic, non-personal text PDF, with a valid cross-reference table.
function pdf(text: string) {
  const stream = `BT /F1 12 Tf 72 720 Td (${text}) Tj ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  ];
  let result="%PDF-1.4\n";const offsets:number[]=[];
  objects.forEach((obj,i)=>{offsets.push(result.length);result+=`${i+1} 0 obj\n${obj}\nendobj\n`;});
  const xref=result.length;
  result+=`xref\n0 6\n0000000000 65535 f \n${offsets.map(v=>String(v).padStart(10,"0")+" 00000 n ").join("\n")}\ntrailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(result);
}
async function main() {
  const text="Monitored telecom alarms and supported incident coordination across 20 sites.";
  const extracted=await extractPdf(pdf(text));
  assert.ok(extracted.text.includes(text));
  assert.match(extracted.sha256,/^[a-f0-9]{64}$/);
  await assert.rejects(extractPdf(new TextEncoder().encode("fake.pdf")));
  await assert.rejects(extractPdf(new Uint8Array(MAX_PDF+1)));
  await assert.rejects(extractPdf(pdf("")));
  const lines=cvLines(extracted.text);
  assert.ok(looksSensitive("hello@example.com"));
  assert.ok(looksSensitive("Ahmed Engineer","Ahmed"));
  assert.ok(looksSensitive("+20 101 234 5678"));
  assert.equal(looksSensitive(text),false);
  assert.equal(cvActionSchema.safeParse({action:"init",label:"test",filename:"evil.exe",size:100}).success,false);
  assert.equal(cvActionSchema.safeParse({action:"init",label:"test",filename:"cv.pdf",size:MAX_PDF+1}).success,false);
  const good={score:7,missing_keywords:["Python"],section_issues:[],wording_issues:[],prioritized_edits:[{priority:"High",line:1,original:lines[0].text,replacement:"Monitored telecom alarms across 20 sites and supported incident coordination.",reason:"Clearer phrasing"}]};
  assert.equal(validateReview(good,lines).score,7);
  assert.equal(validateReview(good,lines).prioritized_edits.length,1);
  assert.equal(validateReview({...good,prioritized_edits:[good.prioritized_edits[0],good.prioritized_edits[0]]},lines).prioritized_edits.length,1);
  assert.equal(validateReview({...good,prioritized_edits:[{...good.prioritized_edits[0],replacement:"Monitored telecom alarms across 20 sites."}]},lines).prioritized_edits.length,0);
  assert.equal(safeReplacement("Led 3 teams across 20 sites","Led 20 teams across 3 sites"),false);
  assert.equal(validateReview({...good,prioritized_edits:[{...good.prioritized_edits[0],replacement:"Monitored telecom alarms with Python"}]},lines).prioritized_edits.length,0);
  assert.throws(()=>validateReview({...good,prioritized_edits:[{...good.prioritized_edits[0],replacement:"Managed 100 sites"}]},lines));
  assert.throws(()=>validateReview({...good,prioritized_edits:[{...good.prioritized_edits[0],line:99}]},lines));
  assert.throws(()=>validateReview({...good,prioritized_edits:[{...good.prioritized_edits[0],original:"invented source"}]},lines));
  const originalFetch=globalThis.fetch;
  process.env.GEMINI_API_KEY="synthetic-test-key";
  process.env.GEMINI_MODEL="gemini-3.5-flash-lite";
  try {
    globalThis.fetch=async (url,init)=>{
      assert.match(String(url),/gemini-3\.5-flash-lite:generateContent$/);
      assert.ok(!String(url).includes("synthetic-test-key"));
      const sent=JSON.parse(String(init?.body));
      assert.deepEqual(JSON.parse(sent.contents[0].parts[0].text).approved_cv_lines,lines);
      return new Response(JSON.stringify({candidates:[{finishReason:"STOP",content:{parts:[{text:JSON.stringify(good)}]}}]}),{status:200});
    };
    assert.equal((await generateReview(lines,{target_titles:["NOC Engineer"]})).score,7);
    globalThis.fetch=async ()=>new Response("",{status:429,headers:{"retry-after":"30"}});
    await assert.rejects(generateReview(lines,{}),e=>e instanceof GeminiError&&e.temporary&&e.retryAfter===30);
  } finally { globalThis.fetch=originalFetch; }
  process.env.CODESPACES="true";process.env.CODESPACE_NAME="test-codespace";process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN="app.github.dev";
  process.env.APP_URL="https://test-codespace-3000.app.github.dev";
  const request=(site:string,origin:string)=>new NextRequest("https://localhost:3000/api/cvs",{method:"POST",headers:{origin,"sec-fetch-site":site}});
  assert.equal(sameOrigin(request("same-origin","https://localhost:3000")),true);
  assert.equal(sameOrigin(request("cross-site","https://localhost:3000")),false);
  assert.equal(sameOrigin(request("same-site","https://localhost:3000")),false);
  process.env.CODESPACES="false";
  assert.equal(sameOrigin(request("same-origin","https://localhost:3000")),false);
  delete process.env.APP_URL;process.env.RENDER="true";process.env.RENDER_EXTERNAL_URL="https://jobradar-test.onrender.com";
  assert.equal(appOrigin(),"https://jobradar-test.onrender.com");
  assert.equal(sameOrigin(request("same-origin","https://jobradar-test.onrender.com")),true);
  assert.equal(sameOrigin(request("same-origin","https://localhost:3000")),false);
  process.env.RENDER_EXTERNAL_URL="https://attacker.invalid";assert.equal(appOrigin(),null);
  process.env.APP_URL="https://jobradar.example";assert.equal(appOrigin(),"https://jobradar.example");
  console.log("PASS real PDF extraction, size/type checks, privacy filters, Zod and evidence validation");
  console.log("PASS mock Gemini response, 429 backoff and Codespaces origin guard");
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
