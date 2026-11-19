import "server-only";
import { NextRequest, NextResponse } from "next/server";
export const json = (value: unknown, status = 200) => NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store"}});
export async function smallJson(request: NextRequest, max = 32768): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim()!=="application/json") return null;
  if (Number(request.headers.get("content-length")??0)>max || !request.body) return null;
  try {
    const reader=request.body.getReader(), chunks:Uint8Array[]=[]; let size=0;
    for (;;) { const {done,value}=await reader.read(); if(done) break; size+=value.length; if(size>max){await reader.cancel();return null;} chunks.push(value); }
    const bytes=new Uint8Array(size); let offset=0; for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
    return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes));
  } catch { return null; }
}
