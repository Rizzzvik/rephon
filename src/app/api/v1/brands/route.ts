import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REPAIR_PRICE_SOURCE_WORKBOOK } from "@/lib/imports/repair-price-columns";
export const dynamic="force-dynamic";
export async function GET(){
  try{
    const db=createSupabaseServerClient();
    const {data,error}=await db.from("phone_brands").select("id,brand_code,name,slug,product_category,status,is_active").order("name");
    if(error)throw error;
    const importedBrandIds=new Set<string>();
    for(let from=0;;from+=1000){
      const {data:models,error:modelError}=await db.from("phone_models").select("brand_id").eq("source_reference",REPAIR_PRICE_SOURCE_WORKBOOK).range(from,from+999);
      if(modelError)throw modelError;
      for(const model of models??[])importedBrandIds.add(model.brand_id);
      if((models??[]).length<1000)break;
    }
    return NextResponse.json({data:(data??[]).filter((brand)=>brand.status===1&&brand.is_active||importedBrandIds.has(brand.id)).map(({id,brand_code,name,slug,product_category})=>({id,brand_code,name,slug,product_category}))});
  }
  catch{return NextResponse.json({error:"Device catalogue is unavailable."},{status:503});}
}
