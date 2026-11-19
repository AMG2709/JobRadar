"use client";
import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { FileText, UploadCloud, ShieldCheck, Download, Trash2, Sparkles, Check, AlertTriangle, LoaderCircle } from "lucide-react";
import { EmptyState, ScoreRing } from "./ui";
import { TailoredPdf } from "./tailored-pdf";
import { CV_BUCKET, MAX_PDF, cvLines, looksSensitive, type CvItem } from "@/lib/cv-schema";

type ApiResponse={ok?:boolean; error?:string; retryAfter?:number; id?:string; path?:string; token?:string; url?:string; cached?:boolean};
async function api(values:Record<string,unknown>):Promise<ApiResponse>{
  try {
    const response=await fetch("/api/cvs",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(values),signal:AbortSignal.timeout(85000)});
    const result=await response.json() as ApiResponse;
    return response.ok?result:{...result,error:result.error??"Something went wrong. Try again."};
  }catch{return {error:"Connection interrupted. Refresh and retry."};}
}
const mb=(size:number)=>(size/1024/1024).toFixed(2)+" MB";

export function CvWorkspace({items,displayName,configured,unavailable,storageUrl,storageKey}:{items:CvItem[];displayName:string;configured:boolean;unavailable:boolean;storageUrl:string;storageKey:string}){
  const router=useRouter();
  const [file,setFile]=useState<File|null>(null),[label,setLabel]=useState(""),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState("");
  const [chosen,setChosen]=useState<string|null>(null);
  const input=useRef<HTMLInputElement>(null);
  const cv=items.find(c=>c.id===chosen)??items[0];
  async function upload(){
    if(!file || !label.trim() || busy)return;
    if(file.size>MAX_PDF || file.size===0 || !/\.pdf$/i.test(file.name) || (file.type && file.type!=="application/pdf")){setError("Choose a PDF no larger than 5 MB.");return;}
    setBusy(true);setNotice("Preparing a secure upload…");setError("");
    try{
      const head=new TextDecoder().decode(await file.slice(0,8).arrayBuffer());
      if(!/^%PDF-\d\.\d$/.test(head))throw new Error("This is not a valid PDF.");
      const started=await api({action:"init",filename:file.name,label:label.trim(),size:file.size});
      if(started.error || !started.id || !started.path || !started.token)throw new Error(started.error??"Could not prepare the upload.");
      setChosen(started.id);setNotice("Uploading privately to Supabase…");
      const client=createClient(storageUrl,storageKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
      const normalized=new Blob([file],{type:"application/pdf"});
      const result=await client.storage.from(CV_BUCKET).uploadToSignedUrl(started.path,started.token,normalized,{contentType:"application/pdf",upsert:false,cacheControl:"0"});
      if(result.error)throw new Error("Upload interrupted. Delete the pending CV and try again.");
      setNotice("Extracting text from your PDF…");
      const complete=await api({action:"finalize",id:started.id});
      if(complete.error)throw new Error(complete.error);
      setFile(null);setLabel("");if(input.current)input.current.value="";
      setNotice("CV uploaded and text extracted. Select safe lines for the AI review.");
    }catch(e){setNotice("");setError(e instanceof Error?e.message:"Upload failed.");}
    finally{setBusy(false);router.refresh();}
  }
  return <div className="cv-workspace">
    <div className="cv-privacy"><ShieldCheck size={22}/><div><strong>Private by design</strong><p>Your PDF and extracted text stay in your private workspace. Gemini receives only professional lines you explicitly approve. Free-tier AI may use inputs to improve its products.</p></div></div>
    <div className="cv-grid">
      <section className="panel cv-library">
        <div className="panel-header"><div><h2>Your CV library</h2><p>PDF only · up to 5 MB · text-based</p></div><span className="small-badge">{items.length}/10</span></div>
        {unavailable?<div className="cv-padding"><p role="alert">Could not load your CVs.</p><button className="button button-secondary" onClick={()=>router.refresh()}>Retry</button></div>:<>
          <form className="cv-upload" onSubmit={e=>{e.preventDefault();void upload();}}>
            <label htmlFor="cv-label">CV label</label>
            <input id="cv-label" value={label} maxLength={120} onChange={e=>setLabel(e.target.value)} required disabled={busy} placeholder={displayName==="Fatma"?"e.g. Major Incident / NOC":"e.g. RAN & Automation"}/>
            <label className="cv-drop" htmlFor="cv-file"><UploadCloud size={24}/><strong>{file?file.name:"Choose a PDF"}</strong><small>{file?mb(file.size):"Browse from your device"}</small></label>
            <input ref={input} className="cv-file-input" id="cv-file" type="file" accept="application/pdf,.pdf" disabled={busy} onChange={e=>{const f=e.target.files?.[0]??null;setFile(f);if(f&&!label)setLabel(f.name.replace(/\.pdf$/i,"").slice(0,120));}}/>
            <button type="submit" disabled={!file||!label.trim()||busy||items.length>=10} className="button button-primary">{busy?<LoaderCircle className="spin" size={17}/>:<UploadCloud size={17}/>} {busy?"Please wait…":"Upload CV"}</button>
            {notice&&<p className="cv-message" role="status">{notice}</p>}{error&&<p className="cv-error" role="alert">{error}</p>}
          </form>
          {items.length===0?<EmptyState title="No CVs yet" description="Upload your original PDF to begin your private review." variant="cv"/>:<div className="cv-list">{items.map(c=><button key={c.id} type="button" className={"cv-row "+(cv?.id===c.id?"cv-selected":"")} onClick={()=>setChosen(c.id)}><span className="action-icon"><FileText size={20}/></span><span><strong>{c.label}</strong><small>{mb(c.byte_size)} · {c.upload_state==="ready"?"Text extracted":c.upload_state==="pending"?"Upload pending":"Upload failed"}</small><small>{c.ai_approved_at?"AI excerpt approved":"AI not approved"}</small></span>{cv?.id===c.id&&<Check size={17}/>}</button>)}</div>}
        </>}
      </section>
      {cv?<CvDetail key={cv.id+":"+cv.ai_approved_at+":"+cv.upload_state} cv={cv} displayName={displayName} configured={configured}/>:<section className="panel"><div className="panel-header"><div><h2>ATS review</h2><p>Evidence, not invented experience.</p></div><Sparkles size={20}/></div><EmptyState title="Select a CV" description="Score, missing keywords and exact text-only edits will appear here." variant="cv"/></section>}
    </div>
  </div>;
}

function CvDetail({cv,displayName,configured}:{cv:CvItem;displayName:string;configured:boolean}){
  const router=useRouter(),[busy,setBusy]=useState(""),[error,setError]=useState(""),[notice,setNotice]=useState(""),[retry,setRetry]=useState(0),[confirmDelete,setConfirmDelete]=useState(false);
  const [selected,setSelected]=useState<number[]>(cv.ai_excerpt.map(l=>l.line)),[ack,setAck]=useState(false),[showLines,setShowLines]=useState(false);
  useEffect(()=>{if(retry<=0)return;const timer=setTimeout(()=>setRetry(n=>Math.max(0,n-1)),1000);return()=>clearTimeout(timer);},[retry]);
  const lines=cvLines(cv.extracted_text??"");
  const dirty=JSON.stringify([...selected].sort((a,b)=>a-b))!==JSON.stringify(cv.ai_excerpt.map(l=>l.line));
  async function action(name:string,extra:Record<string,unknown>={}){
    if(busy)return;setBusy(name);setError("");setNotice("");
    try{const result=await api({action:name,id:cv.id,...extra});if(result.error){setError(result.error);if(result.retryAfter)setRetry(result.retryAfter);return;}
      if(name==="download"&&result.url){window.location.assign(result.url);return;}
      setNotice(name==="review"?(result.cached?"Saved review loaded.":"Review complete."):"Saved successfully.");router.refresh();
    }finally{setBusy("");}
  }
  return <section className="panel cv-detail">
    <div className="panel-header"><div><h2>{cv.label}</h2><p>{cv.original_filename}</p></div><span className="small-badge">{cv.upload_state}</span></div>
    <div className="cv-padding">
      <div className="cv-actions">
        {cv.upload_state==="ready"&&<button className="button button-secondary" disabled={!!busy} onClick={()=>void action("download")}><Download size={17}/> Original PDF</button>}
        {cv.upload_state==="pending"&&<button className="button button-primary" disabled={!!busy} onClick={()=>void action("finalize")}>Retry processing</button>}
        <button className="button button-secondary cv-danger" disabled={!!busy} onClick={()=>setConfirmDelete(true)}><Trash2 size={17}/> Delete</button>
      </div>
      {confirmDelete&&<div className="cv-confirm"><strong>Delete this CV and its reviews?</strong><p>This removes the original PDF and extracted text. It cannot be undone.</p><div className="cv-actions"><button onClick={()=>void action("delete",{confirmed:true})} disabled={!!busy} className="button button-primary">Confirm delete</button><button onClick={()=>setConfirmDelete(false)} className="button button-secondary">Cancel</button></div></div>}
      {cv.upload_state!=="ready"?<p className="cv-message">{cv.upload_state==="pending"?"Finish or retry processing after uploading.":"The PDF could not be validated. Delete it and use a text-based PDF."}</p>:<>
        <div className="cv-section"><h3>1. Review your extracted text</h3><p>{lines.length} lines extracted. The PDF layout is never changed.</p>
          <button className="button button-secondary" onClick={()=>setShowLines(v=>!v)}>{showLines?"Hide text":"Show text & select AI excerpt"}</button>
          {showLines&&<div className="cv-lines"><p className="cv-warning"><AlertTriangle size={17}/> Select only generic professional facts. Skip names, employers, clients, project IDs, dates or details that identify you, addresses, emails and phone numbers. Detected contact lines are disabled; you are responsible for reviewing all others.</p>
            <div className="cv-actions"><button className="button button-secondary" disabled={!!busy} onClick={()=>{setSelected(lines.filter(l=>!looksSensitive(l.text,displayName)&&l.text.length<=1200).slice(0,300).map(l=>l.line));setAck(false);}}>Select candidate lines</button><button className="button button-secondary" disabled={!!busy} onClick={()=>{setSelected([]);setAck(false);}}>Clear selection</button></div>
            <div className="cv-line-scroll">{lines.map(l=>{const blocked=looksSensitive(l.text,displayName)||l.text.length>1200;return <label className={"cv-line "+(blocked?"cv-blocked":"")} key={l.line}><input type="checkbox" disabled={blocked||!!busy||(!selected.includes(l.line)&&selected.length>=300)} checked={selected.includes(l.line)&&!blocked} onChange={e=>{setSelected(s=>e.target.checked?[...s,l.line]:s.filter(n=>n!==l.line));setAck(false);}}/><span><small>Line {l.line}{blocked?" · excluded for privacy":""}</small>{l.text}</span></label>;})}</div>
            <p className="cv-message">{selected.length} selected. This exact selection, not your PDF, is sent to Gemini.</p>
            <label className="cv-consent"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)}/> I reviewed these lines, removed all identifying or confidential information, and understand Google may use free-tier inputs to improve its products.</label>
            <div className="cv-actions"><button className="button button-primary" disabled={!!busy||!ack||!selected.length} onClick={()=>void action("approve",{lines:selected,acknowledged:true})}><ShieldCheck size={17}/> Approve selected lines</button>{cv.ai_approved_at&&<button disabled={!!busy} className="button button-secondary" onClick={()=>void action("revoke")}>Revoke AI access</button>}</div>
          </div>}
        </div>
        <div className="cv-section"><h3>2. ATS readiness</h3><p>AI score is an estimate based only on the approved excerpt and your target roles, not an actual employer ATS.</p>
          {!configured&&<p className="cv-warning">Gemini is not configured yet. Add your free-tier API key to the private environment.</p>}
          {!cv.ai_approved_at&&<p className="cv-message">Approve a non-identifying excerpt first.</p>}
          <button className="button button-primary" disabled={!!busy||!configured||!cv.ai_approved_at||dirty||retry>0} onClick={()=>void action("review")}><Sparkles size={17}/>{retry>0?`Retry in ${retry}s`:cv.review?"Review CV (cached if unchanged)":"Run ATS review"}</button>
          {cv.review&&<div className="cv-results"><div className="ats-preview"><ScoreRing score={cv.review.score} label="ATS estimate"/><div><h3>Last ATS review</h3><p>{new Date(cv.review.created_at).toLocaleDateString()} · AI estimate · approved excerpt only</p></div></div>
          <h4>Missing keywords</h4><p>Gaps only. Never add an unsupported skill.</p><div className="cv-keywords">{cv.review.missing_keywords.length?cv.review.missing_keywords.map((word,i)=><span key={i}>{word}</span>):<p>No specific gaps identified in the excerpt.</p>}</div>
          {(["section_issues","wording_issues"] as const).map(key=><div key={key}><h4>{key==="section_issues"?"Section issues":"Wording issues"}</h4>{cv.review![key].length?cv.review![key].map((issue,i)=><div key={i} className="cv-issue"><span className="small-badge">Line {issue.line}</span><p>{issue.issue}</p></div>):<p>No issues flagged.</p>}</div>)}
          <h4>Prioritized text edits</h4><p>Verify every suggestion against your real experience before making changes.</p>{cv.review.prioritized_edits.length?cv.review.prioritized_edits.map((edit,i)=><div key={i} className="cv-edit"><span className="small-badge">{edit.priority} · Line {edit.line}</span><p><strong>Replace this exact line</strong></p><blockquote>{edit.original}</blockquote><p><strong>With this line</strong></p><blockquote>{edit.replacement}</blockquote><p>{edit.reason}</p></div>):<p>No supported text edits proposed.</p>}</div>}
          {cv.review&&cv.ai_approved_at&&!dirty&&<TailoredPdf key={cv.id+cv.review.created_at} cvId={cv.id} edits={cv.review.prioritized_edits}/>}
        </div>
      </>}
      {!!busy&&<p role="status" className="cv-message"><LoaderCircle className="spin" size={16}/> Working…</p>}{notice&&<p role="status" className="cv-message">{notice}</p>}{error&&<p role="alert" className="cv-error">{error}</p>}
    </div>
  </section>;
}
