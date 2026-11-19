import assert from "node:assert/strict";
import { renderToString } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { Dashboard } from "../components/dashboard";
import { AppShell } from "../components/app-shell";
import { AssistantWorkspace } from "../components/assistant-workspace";
import { CvWorkspace } from "../components/cv-workspace";
import { JobsWorkspace } from "../components/jobs-workspace";
import { SuggestedWorkspace } from "../components/suggested-workspace";
import { SettingsWorkspace } from "../components/settings-workspace";
import { OnboardingForm } from "../components/onboarding-form";
import type { JobDetail } from "../lib/job-schema";
import type { CvItem } from "../lib/cv-schema";
import type { ReactNode } from "react";

// Synthetic data only: no live account, CV, or API credentials are needed.
const noop=()=>{};
const router={push:noop,replace:noop,refresh:noop,back:noop,forward:noop,prefetch:noop} as unknown as AppRouterInstance;
const owner="a1111111-1111-4111-8111-111111111111",id="b2222222-2222-4222-8222-222222222222",date="2026-11-18T23:30:00Z";
const job:JobDetail={id,title:"RAN Engineer",company:"Synthetic company",company_key:"synthetic",location:"Cairo",country:"Egypt",created_at:date,score:8.1,verdict:"apply",statuses:[{owner_id:owner,status:"applied",applied_at:date}],badges:[],posting_text:"Network troubleshooting",requirements:["Network troubleshooting"],contact_email:null,source_url:"https://example.invalid/jobs/1",stated_salary:null,analysis:null,kit:null,notes:[{id,body:"Interview notes",created_at:date}]};
const edit={priority:"Medium" as const,line:1,original:"Lead team operations",replacement:"Lead operations team",reason:"Clarity"};
const cv:CvItem={id,label:"Telecom CV",original_filename:"fixture.pdf",byte_size:1000,upload_state:"ready",extracted_text:edit.original,ai_excerpt:[{line:1,text:edit.original}],ai_approved_at:date,created_at:date,review:{score:7.5,missing_keywords:["RAN"],section_issues:[],wording_issues:[],prioritized_edits:[edit],created_at:date,model:"fixture"}};
const people=[{id:owner,display_name:"Demo"}];
const cvProps={displayName:"Demo",configured:true,unavailable:false,storageUrl:"https://example.invalid",storageKey:"fixture"};
function render(path:string,children:ReactNode){return renderToString(<AppRouterContext.Provider value={router}><PathnameContext.Provider value={path}><AppShell displayName="Demo">{children}</AppShell></PathnameContext.Provider></AppRouterContext.Provider>);}
const fixtures:[string,ReactNode,string[]][]=[
 ["/",<Dashboard key="home" displayName="Demo" owner={owner} jobs={[job]} unavailable={false}/>,["Hi,","Recent jobs","RAN Engineer"]],
 ["/jobs",<JobsWorkspace key="jobs" initial={[job]} initialDetail={job} people={people} owner={owner} unavailable={false}/>,["Application tracking","19/11/2026","Interview notes","Not disclosed"]],
 ["/cvs",<CvWorkspace key="cv-populated" {...cvProps} items={[cv]}/>,["Last ATS review","19/11/2026","Generate PDF preview"]],
 ["/cvs",<CvWorkspace key="cv-empty" {...cvProps} items={[]}/>,["No CVs yet","Upload CV"]],
 ["/assistant",<AssistantWorkspace key="assistant"/>,["Message JobRadar","Send message","Chats"]],
 ["/suggested",<SuggestedWorkspace key="suggested"/>,["Suggested jobs","Search Now","Loading"]],
 ["/settings",<SettingsWorkspace key="settings" displayName="Demo" email="test@example.invalid"/>,["Appearance","Sign out"]],
 ["/onboarding",<OnboardingForm key="onboarding" email="test@example.invalid"/>,["Target roles","Egypt","Open workspace"]],
];
for(const [path,element,expected] of fixtures){
 const oldTZ=process.env.TZ;
 process.env.TZ="America/Los_Angeles";const a=render(path,element);
 process.env.TZ="Africa/Cairo";const b=render(path,element);
 if(oldTZ===undefined)delete process.env.TZ;else process.env.TZ=oldTZ;
 assert.equal(a,b,`${path} SSR should not depend on the machine timezone`);
 for(const value of expected)assert.ok(a.includes(value),`${path} missing ${value}`);
 assert.ok(!/type="checkbox"/.test(a),`${path} contains repeated checkbox UI`);
 assert.match(a,/aria-label="Mobile navigation"/);
 console.log(`PASS ${path}: SSR, navigation, initial content, stable dates`);
}
