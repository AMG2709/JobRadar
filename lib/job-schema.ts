import { z } from "zod";
export const statuses=["saved","applied","interview","offer","rejected","no_response"] as const;
export const statusLabel:Record<(typeof statuses)[number],string>={saved:"Saved",applied:"Applied",interview:"Interview",offer:"Offer",rejected:"Rejected",no_response:"No response"};
export const sourceTypes=["text","link","screenshot","suggestion"] as const;
export const urlSchema=z.string().trim().max(2048).refine(s=>{try{const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port;}catch{return false;}},"Use a public HTTPS link");
export const postingSchema=z.object({title:z.string().trim().min(1).max(240),company:z.string().trim().max(240).default(""),location:z.string().trim().max(300).default(""),country:z.string().trim().max(100).default(""),posting_text:z.string().trim().min(1).max(30000),requirements:z.array(z.string().trim().max(500)).max(40).default([]),contact_email:z.string().trim().max(320).default(""),stated_salary:z.string().trim().max(300).default(""),source_type:z.enum(sourceTypes),source_url:z.union([urlSchema,z.literal("")]).default("")});
export type Posting=z.infer<typeof postingSchema>;
export const literalEmails=(s:string)=>[...new Set(s.match(/[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+/gi)??[])];
const normalizeQuote=(s:string)=>s.replace(/\s+/g," ").trim();
export function postingContains(text:string,quote:string){const normalized=normalizeQuote(quote);return Boolean(normalized)&&normalizeQuote(text).includes(normalized);}
export function verifiedFields<T extends Pick<Posting,"requirements"|"contact_email"|"stated_salary">>(p:T,text:string){
 return {...p,requirements:[...new Set(p.requirements.map(normalizeQuote).filter(r=>postingContains(text,r)))],contact_email:z.email().safeParse(p.contact_email.trim()).success&&literalEmails(text).includes(p.contact_email.trim())?p.contact_email.trim():"",stated_salary:postingContains(text,p.stated_salary)?normalizeQuote(p.stated_salary):""};
}
export function sanitizePosting(p:Posting){
 const clean=verifiedFields(p,p.posting_text);
 const omitted:string[]=[];
 if(p.requirements.some(r=>r.trim()&&!postingContains(p.posting_text,r)))omitted.push("unverified requirements");
 if(p.contact_email&&!clean.contact_email)omitted.push("unverified contact email");
 if(p.stated_salary&&!clean.stated_salary)omitted.push("unverified salary");
 return {posting:clean,omitted};
}
export function validatePosting(p:Posting){return sanitizePosting(p).omitted.length===0;}
export const extractedSchema=z.object({title:z.string().max(240),company:z.string().max(240),location:z.string().max(300),country:z.string().max(100),requirements:z.array(z.string().max(500)).max(40),contact_email:z.string().max(320),stated_salary:z.string().max(300)});
const id=z.uuid();
export const jobActionSchema=z.discriminatedUnion("action",[
 z.object({action:z.literal("fetch"),url:urlSchema}),
 z.object({action:z.literal("extract"),text:z.string().trim().min(1).max(30000),acknowledged:z.literal(true)}),
 z.object({action:z.literal("ocr"),image:z.string().min(16).max(2800000),mime:z.enum(["image/jpeg","image/png"]),acknowledged:z.literal(true)}),
 z.object({action:z.literal("save"),posting:postingSchema}),
 z.object({action:z.literal("analyze"),id}),z.object({action:z.literal("kit"),id,analysisId:id}),
 z.object({action:z.literal("status"),id,status:z.enum(statuses)}),
 z.object({action:z.literal("badge"),id,recommended:z.boolean()}),
 z.object({action:z.literal("note"),id,body:z.string().trim().min(1).max(10000)}),
 z.object({action:z.literal("delete_note"),id,noteId:id,confirmed:z.literal(true)}),
]);
const line=z.number().int().positive();
const fitMatch=z.object({requirement:z.string().min(1).max(500),line,evidence:z.string().min(1).max(1200)});
export const fitSchema=z.object({best_cv_id:id,verdict:z.enum(["apply","apply_with_edits","skip"]),fit_score:z.number().min(0).max(10),reason:z.string().min(1).max(600),matched_requirements:z.array(fitMatch).max(25),missing_requirements:z.array(z.string().min(1).max(500)).max(40),salary:z.object({min:z.number().positive().max(1e10),max:z.number().positive().max(1e10),currency:z.string().regex(/^[A-Z]{3}$/),confidence:z.enum(["low","medium","high"]),basis:z.string().min(1).max(300)}).nullable()});
export type Fit=z.infer<typeof fitSchema>;
export const editSchema=z.array(z.object({line,original:z.string().min(1).max(1200),replacement:z.string().min(1).max(1200),reason:z.string().min(1).max(300)})).max(8);
export type JobEdit=z.infer<typeof editSchema>[number];
export type JobSummary={id:string;title:string;company:string;company_key:string;location:string;country:string;created_at:string;score:number|null;verdict:Fit["verdict"]|null;statuses:{owner_id:string;status:(typeof statuses)[number];applied_at:string|null}[];badges:string[]};
export type JobAnalysis={id:string;best_cv_id:string;cv_label:string;fit_score:number;verdict:Fit["verdict"];reason:string;matched_requirements:Fit["matched_requirements"];missing_requirements:string[];salary_kind:string;salary_posted_text:string|null;estimated_monthly_min:number|null;estimated_monthly_max:number|null;salary_currency:string|null;salary_confidence:string|null;salary_basis:string|null;created_at:string};
export type JobDetail=JobSummary & {posting_text:string;requirements:string[];contact_email:string|null;source_url:string|null;stated_salary:string|null;analysis:JobAnalysis|null;kit:{email_subject:string;email_body:string;cv_edits:JobEdit[]}|null;notes:{id:string;body:string;created_at:string}[]};
