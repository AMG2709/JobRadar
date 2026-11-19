import { z } from "zod";
export const MAX_PDF = 5 * 1024 * 1024;
export const CV_BUCKET = "jobradar-cvs";
export const cvActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("init"), label: z.string().trim().min(1).max(120), filename: z.string().trim().min(1).max(255).refine(v => /\.pdf$/i.test(v) && !/[\x00-\x1f/\\]/.test(v)), size: z.number().int().min(1).max(MAX_PDF) }),
  z.object({ action: z.literal("finalize"), id: z.uuid() }),
  z.object({ action: z.literal("download"), id: z.uuid() }),
  z.object({ action: z.literal("delete"), id: z.uuid(), confirmed: z.literal(true) }),
  z.object({ action: z.literal("approve"), id: z.uuid(), lines: z.array(z.number().int().min(1).max(10000)).min(1).max(300), acknowledged: z.literal(true) }),
  z.object({ action: z.literal("revoke"), id: z.uuid() }),
  z.object({ action: z.literal("review"), id: z.uuid() }),
]);
export const excerptSchema = z.array(z.object({ line: z.number().int().positive(), text: z.string().min(1).max(1200) })).max(300);
export type Excerpt = z.infer<typeof excerptSchema>;
export const cvLines = (text: string) => text.split("\n").map((text, i) => ({ line: i+1, text })).filter(l => l.text.trim());
const connectors=new Set("a an the and or for to in of by from with on across as".split(" "));
const factWords=(s:string)=>(s.toLowerCase().match(/[\p{L}\p{N}+#]+/gu)??[]).filter(w=>!connectors.has(w)).sort().join("|");
export function safeReplacement(original:string,replacement:string){const numbers=(s:string)=>(s.match(/\d+(?:[.,]\d+)*/g)??[]).join("|");return original.trim()!==replacement.trim()&&Boolean(replacement.trim())&&factWords(original)===factWords(replacement)&&numbers(original)===numbers(replacement)&&!/[\r\n\x00-\x1f]/.test(replacement);}
export function uniqueSafeEdits<T extends {line:number;original:string;replacement:string}>(edits:T[]):T[]{const seen=new Set<number>();return edits.filter(e=>{if(seen.has(e.line)||!safeReplacement(e.original,e.replacement))return false;seen.add(e.line);return true;});}
// A conservative extra check. Users must still remove names, employers,
// project identifiers, addresses and any identifying facts themselves.
export function looksSensitive(text: string, displayName = "") {
  return /https?:|www\.|@|\b(?:linkedin|github|passport|national id|date of birth|address|phone|mobile|email)\b|(?:\+?\d[\s().-]*){7,}/i.test(text) ||
    Boolean(displayName && new RegExp("(?:^|\\W)" + displayName.replace(/[.*+?^\$\{\}()|[\]\\]/g, "\\$&") + "(?:$|\\W)", "i").test(text));
}
const issue = z.object({ line: z.number().int().positive(), issue: z.string().min(1).max(400) });
export const reviewSchema = z.object({
  score: z.number().min(0).max(10),
  missing_keywords: z.array(z.string().min(1).max(100)).max(30),
  section_issues: z.array(issue).max(12),
  wording_issues: z.array(issue).max(12),
  prioritized_edits: z.array(z.object({ priority: z.enum(["High","Medium","Low"]), line: z.number().int().positive(), original: z.string().min(1).max(1200), replacement: z.string().min(1).max(1200), reason: z.string().min(1).max(400) })).max(12),
});
export type Review = z.infer<typeof reviewSchema>;
export type CvItem = { id: string; label: string; original_filename: string; byte_size: number; upload_state: "pending"|"ready"|"failed"; extracted_text: string|null; ai_excerpt: Excerpt; ai_approved_at: string|null; created_at: string; review: (Review & { created_at: string; model: string }) | null };
