"use client";
import { useState } from "react";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { countryOptions, defaultTitles, targetTitles, workModes } from "@/lib/onboarding";

export function OnboardingForm({ email }: { email: string }) {
  const [saving, setSaving] = useState(false);
  const [titles,setTitles]=useState<string[]>([...defaultTitles]);
  const [countries,setCountries]=useState<string[]>([...countryOptions]);
  const [modes,setModes]=useState<string[]>([...workModes]);
  const toggle=(old:string[],value:string)=>old.includes(value)?old.filter(v=>v!==value):[...old,value];
  return <form method="post" action="/api/onboarding" className="onboard-form" onSubmit={() => setSaving(true)}>
    <fieldset className="onboard-section"><legend>Target roles</legend><div className="choice-chips">{targetTitles.map(title=><button type="button" key={title} className={`choice-chip ${titles.includes(title)?"selected":""}`} aria-pressed={titles.includes(title)} onClick={()=>setTitles(t=>toggle(t,title))}>{title}</button>)}{targetTitles.filter(t=>titles.includes(t)).map(t=><input key={t} type="hidden" name="titles" value={t}/>)}</div></fieldset>
    <fieldset className="onboard-section"><legend>Preferred markets</legend><div className="choice-chips">{countryOptions.map(country=><button type="button" key={country} className={`choice-chip ${countries.includes(country)?"selected":""}`} aria-pressed={countries.includes(country)} disabled={country==="Egypt"} onClick={()=>setCountries(c=>toggle(c,country))}>{country}</button>)}{countryOptions.filter(c=>countries.includes(c)).map(c=><input key={c} type="hidden" name="countries" value={c}/>)}</div></fieldset>
    <fieldset className="onboard-section"><legend>Work mode</legend><div className="choice-chips">{workModes.map(mode=><button type="button" key={mode} className={`choice-chip capitalize ${modes.includes(mode)?"selected":""}`} aria-pressed={modes.includes(mode)} onClick={()=>setModes(m=>toggle(m,mode))}>{mode}</button>)}{workModes.filter(m=>modes.includes(m)).map(m=><input key={m} type="hidden" name="modes" value={m}/>)}</div></fieldset>
    <fieldset className="onboard-section"><legend><span className="step-number">04</span> Application details</legend><p>Stored privately. Your contact details are never shared with the other member.</p><label className="form-label" htmlFor="contactEmail">Contact email</label><input className="field-input" id="contactEmail" type="email" name="contactEmail" maxLength={320} defaultValue={email} autoComplete="email"/><label className="form-label" htmlFor="signature">Email signature (optional)</label><textarea className="field-input" name="signature" id="signature" rows={3} maxLength={2000} placeholder="Your name and preferred sign-off"/></fieldset>
    <div className="onboard-bottom"><p><ShieldCheck size={18}/> Private preferences.</p><button type="submit" disabled={saving||!titles.length||!modes.length} className="button button-primary">{saving ? <><LoaderCircle className="spin" size={18}/> Saving…</> : <>Open workspace <ArrowRight size={19}/></>}</button></div>
  </form>;
}
