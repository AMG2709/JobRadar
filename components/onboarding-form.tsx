"use client";
import { useState } from "react";
import { ArrowRight, LoaderCircle, ShieldCheck } from "lucide-react";
import { countryOptions, defaultTitles, targetTitles, workModes } from "@/lib/onboarding";

export function OnboardingForm({ email }: { email: string }) {
  const [saving, setSaving] = useState(false);
  return <form method="post" action="/api/onboarding" className="onboard-form" onSubmit={() => setSaving(true)}>
    <fieldset className="onboard-section"><legend><span className="step-number">01</span> Target roles</legend><p>Choose the roles you want JobRadar to prioritize. These are preferences, not claims about your experience.</p><div className="onboard-grid">{targetTitles.map(title => <label className="check-choice" key={title}><input type="checkbox" name="titles" value={title} defaultChecked={defaultTitles.includes(title)}/><span>{title}</span></label>)}</div></fieldset>
    <fieldset className="onboard-section"><legend><span className="step-number">02</span> Preferred markets</legend><p>Egypt stays first. Select the additional markets you would consider.</p><div className="market-prefs"><input type="hidden" name="countries" value="Egypt"/>{countryOptions.map((country,index) => <label key={country} className="check-choice"><input type="checkbox" name={index ? "countries" : undefined} value={country} defaultChecked disabled={index===0}/><span>{country}</span><small>{String(index+1).padStart(2,"0")}</small></label>)}</div></fieldset>
    <fieldset className="onboard-section"><legend><span className="step-number">03</span> Work mode</legend><div className="onboard-grid modes">{workModes.map(mode => <label className="check-choice" key={mode}><input type="checkbox" name="modes" value={mode} defaultChecked/><span className="capitalize">{mode}</span></label>)}</div></fieldset>
    <fieldset className="onboard-section"><legend><span className="step-number">04</span> Application details</legend><p>Stored privately. Your contact details are never shared with the other member.</p><label className="form-label" htmlFor="contactEmail">Contact email</label><input className="field-input" id="contactEmail" type="email" name="contactEmail" maxLength={320} defaultValue={email} autoComplete="email"/><label className="form-label" htmlFor="signature">Email signature (optional)</label><textarea className="field-input" name="signature" id="signature" rows={3} maxLength={2000} placeholder="Your name and preferred sign-off"/></fieldset>
    <div className="onboard-bottom"><p><ShieldCheck size={18}/> Your preferences are private. Upload your CVs in the next stage.</p><button type="submit" disabled={saving} className="button button-primary">{saving ? <><LoaderCircle className="spin" size={18}/> Saving…</> : <>Open my workspace <ArrowRight size={19}/></>}</button></div>
  </form>;
}
