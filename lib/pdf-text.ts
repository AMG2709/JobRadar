import "server-only";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createHash } from "node:crypto";
import { MAX_PDF } from "./cv-schema";

export async function extractPdf(bytes: Uint8Array) {
  if (bytes.length < 16 || bytes.length > MAX_PDF || new TextDecoder().decode(bytes.slice(0, 8)).match(/^%PDF-\d\.\d$/) === null) throw new Error("invalid_pdf");
  if (!new TextDecoder().decode(bytes.slice(-1024)).includes("%%EOF")) throw new Error("invalid_pdf");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const task = getDocument({ data: bytes, stopAtErrors: true, verbosity: 0, useWasm: false, useSystemFonts: false });
  const timer = setTimeout(() => { void task.destroy().catch(() => {}); }, 20000);
  try {
    const doc = await task.promise;
    if (doc.numPages > 30 || doc.numPages < 1) throw new Error("page_limit");
    const lines: string[] = [];
    let total = 0;
    for (let number=1; number<=doc.numPages; number++) {
      const page = await doc.getPage(number);
      const content = await page.getTextContent();
      let line = "";
      let y: number | undefined;
      const flush = () => {
        const cleaned = line.replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g," ").trim();
        if (cleaned) { total += cleaned.length+1; lines.push(cleaned); }
        line="";
      };
      for (const item of content.items) {
        if (!("str" in item)) continue;
        const nextY = item.transform[5];
        if (y !== undefined && Math.abs(nextY-y)>3) flush();
        line += (line && !/\s$/.test(line) && !/^\s/.test(item.str) ? " " : "") + item.str;
        y=nextY;
        if (item.hasEOL) { flush(); y=undefined; }
        if (total+line.length>250000 || lines.length>10000) throw new Error("text_limit");
      }
      flush(); page.cleanup();
    }
    const text = lines.join("\n");
    if (text.trim().length<40) throw new Error("no_text");
    return { text, sha256 };
  } finally { clearTimeout(timer); await task.destroy().catch(() => {}); }
}
