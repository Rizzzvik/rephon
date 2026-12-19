import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REPAIR_COMPONENT_PRICE_COLUMNS, REPAIR_PRICE_SOURCE_WORKBOOK } from "@/lib/imports/repair-price-columns";
export const dynamic="force-dynamic";
export async function GET(){
  try{
    const db=createSupabaseServerClient();
    const {data,error}=await db.from("repair_issues").select("issue_code,issue_name,issue_category,description").eq("status",1).order("issue_category").order("issue_name");
    if(error)throw error;
    const {data:imported,error:importError}=await db.from("model_repair_price_tags").select("id").eq("source_workbook",REPAIR_PRICE_SOURCE_WORKBOOK).limit(1);
    if(importError)throw importError;
    const workbookIssues=(imported?.length?REPAIR_COMPONENT_PRICE_COLUMNS:[]).map((part)=>({issue_code:part.code,issue_name:part.name,issue_category:"Phone repair",description:null}));
    const workbookNames=new Set(workbookIssues.map((issue)=>issue.issue_name.toLowerCase()));
    return NextResponse.json({data:[...workbookIssues,...(data??[]).filter((issue)=>!workbookNames.has(issue.issue_name.toLowerCase()))]});
  }catch{return NextResponse.json({error:"Repair options are unavailable."},{status:503});}
}
