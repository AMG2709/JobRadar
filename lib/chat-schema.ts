import {z} from "zod";
export const attachmentSchema=z.object({mime:z.enum(["application/pdf","image/png","image/jpeg","text/plain"]),data:z.string().min(1).max(7000000)});
export const chatAction=z.discriminatedUnion("action",[
 z.object({action:z.literal("create")}),z.object({action:z.literal("delete"),threadId:z.uuid(),confirmed:z.literal(true)}),
 z.object({action:z.literal("send"),threadId:z.uuid(),message:z.string().trim().min(1).max(12000),useContext:z.boolean(),acknowledged:z.literal(true),attachment:attachmentSchema.optional()})
]);
export type ChatThread={id:string;title:string;updated_at:string};
export type ChatMessage={id:string;role:"user"|"assistant";content:string;created_at:string};
