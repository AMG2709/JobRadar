import type {Metadata} from "next";
import {requireMember} from "@/lib/auth/session";
import {AssistantWorkspace} from "@/components/assistant-workspace";
export const metadata:Metadata={title:"AI Assistant"};
export default async function AssistantPage(){await requireMember();return <AssistantWorkspace/>;}
