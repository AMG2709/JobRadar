import "server-only";
import { lookup } from "node:dns/promises";
import https from "node:https";
import { urlSchema } from "./job-schema";
// Only recognized public job sites. No arbitrary host, redirects, credentials,
// cookies or network access to private addresses. Manual text works everywhere.
const hosts=["linkedin.com","indeed.com","wuzzuf.net","bayt.com","naukrigulf.com","gulftalent.com","glassdoor.com","greenhouse.io","lever.co","workdayjobs.com","smartrecruiters.com","jobs.telecomegypt.com","careers.vodafone.com","jobs.ericsson.com","jobs.nokia.com"];
export function allowedJobUrl(s:string){if(!urlSchema.safeParse(s).success)return false;const u=new URL(s);return hosts.some(h=>u.hostname===h||u.hostname.endsWith("."+h));}
export function publicIPv4(s:string){const p=s.split(".").map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))return false;const [a,b,c]=p;return a>0&&a<224&&a!==10&&a!==127&&!(a===100&&b>=64&&b<=127)&&!(a===169&&b===254)&&!(a===172&&b>=16&&b<=31)&&!(a===192&&(b===168||b===0||b===2||b===88&&c===99))&&!(a===198&&(b===18||b===19||b===51))&&!(a===203&&b===0);}
export function htmlText(html:string){return html.replace(/<!--[\s\S]*?-->/g,"").replace(/<(script|style|noscript|svg|head)\b[^>]*>[\s\S]*?<\/\1\s*>/gi," ").replace(/<\/?(?:p|br|li|div|h[1-6]|section|article|tr)\b[^>]*>/gi,"\n").replace(/<[^>]*>/g," ").replace(/&(?:nbsp|amp|lt|gt|quot|#39);/gi,s=>({"&nbsp;":" ","&amp;":"&","&lt;":"<","&gt;":">","&quot;":"\"","&#39;":"'"}[s.toLowerCase()]??s)).replace(/[^\S\n]+/g," ").replace(/\n\s*\n/g,"\n").trim().slice(0,30000);}
export async function fetchJobText(raw:string){
 if(!allowedJobUrl(raw))throw new Error("manual");const u=new URL(raw);
 const {address}=await Promise.race([lookup(u.hostname,{family:4}),new Promise<never>((_,reject)=>{const t=setTimeout(()=>reject(new Error("timeout")),4000);t.unref();})]);
 if(!publicIPv4(address))throw new Error("manual");
 return new Promise<string>((resolve,reject)=>{
  const req=https.request({hostname:address,servername:u.hostname,port:443,path:u.pathname+u.search,method:"GET",headers:{Host:u.hostname,Accept:"text/html,text/plain","Accept-Encoding":"identity","User-Agent":"JobRadar/1.0"},rejectUnauthorized:true,agent:false},res=>{
   if(res.statusCode!==200||!/^text\/(html|plain)/i.test(String(res.headers["content-type"]))||res.headers["content-encoding"]&&res.headers["content-encoding"]!=="identity"){res.destroy();reject(new Error("manual"));return;}
   const chunks:Buffer[]=[];let size=0;res.on("data",(chunk:Buffer)=>{size+=chunk.length;if(size>800000){res.destroy(new Error("limit"));return;}chunks.push(chunk);});res.on("error",reject);res.on("end",()=>{const s=htmlText(Buffer.concat(chunks).toString("utf8"));if(s.length<120||/^(?:sign in|access denied|just a moment)/i.test(s))reject(new Error("manual"));else resolve(s);});
  });const timer=setTimeout(()=>req.destroy(new Error("timeout")),8000);req.on("close",()=>clearTimeout(timer));req.on("error",reject);req.end();
 });
}
