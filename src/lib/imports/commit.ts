import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { mapWorkbookRows, REPAIR_COMPONENT_PRICE_COLUMNS, REPAIR_PRICE_SOURCE_WORKBOOK, type ImportWorkbook } from "./workbooks";

type StagedRows = Record<string, Array<Record<string, unknown>>>;
type StagedReport = { rows?: StagedRows; stagedRowsGzip?: string; sheets?: Array<{ name: string }> };
type ImportBatch = { id: string; workbook: ImportWorkbook; status: string; report: StagedReport; total_rows: number };

async function readAllPages<T, E>(fetchPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: E | null }>) {
  const pageSize = 500;
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return rows;
  }
}

const asBool = (value: unknown) => value === true || value === "1" || Number(value) === 1;
const text = (value: unknown) => String(value ?? "").trim();
const stableRuleKey = (kind:string,row:Record<string,unknown>,fields:string[]) => `${kind}:${createHash("sha256").update(fields.map((field)=>text(row[field]).toLowerCase()).join("\u001f")).digest("hex")}`;

async function upsert(client: SupabaseClient, table: string, values: Record<string, unknown>[], onConflict: string) {
  if (!values.length) return 0;
  for (let start = 0; start < values.length; start += 1000) {
    const { error } = await client.from(table).upsert(values.slice(start, start + 1000), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
  return values.length;
}

export async function commitImport(client: SupabaseClient, batch: ImportBatch, actorId: string) {
  if (batch.status !== "preview") throw new Error("Only a preview batch can be committed.");
  const rows = batch.report.rows ?? (batch.report.stagedRowsGzip
    ? JSON.parse(gunzipSync(Buffer.from(batch.report.stagedRowsGzip, "base64")).toString("utf8")) as StagedRows
    : {});
  const count: Record<string, number> = {};
  const note = (table: string, n: number) => { count[table] = (count[table] ?? 0) + n; };

  if(batch.workbook === "REPAIR_PRICE_MASTER.xlsx") {
    const sourceRows=rows.REPAIR_NET_PRICE_WIDE??[];
    const brands=new Map<string,string>();const models=new Map<string,{brand:string;code:string;name:string;year:unknown}>();
    for(const r of sourceRows){const brand=text(r.brand_code).padStart(2,"0"),model=text(r.model_code).padStart(3,"0");brands.set(brand,text(r.brand_name));models.set(`${brand}:${model}`,{brand,code:model,name:text(r.model_name),year:r.launch_year??null});}
    const existingBrands=await readAllPages((from,to)=>client.from("phone_brands").select("id,brand_code,name,slug").order("id").range(from,to));
    const brandByCode=new Map((existingBrands??[]).filter((r)=>r.brand_code).map((r)=>[String(r.brand_code),r]));
    const newBrands=[...brands].filter(([code])=>!brandByCode.has(code)).map(([code,name])=>({brand_code:code,name,slug:`${name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}-${code}`,is_active:false,status:0,verification_status:"needs_review",notes:"Imported as an inactive catalogue reference from the REPHON source workbook; verify before publishing."}));
    note("phone_brands",await upsert(client,"phone_brands",newBrands,"brand_code"));
    const allBrands=await readAllPages((from,to)=>client.from("phone_brands").select("id,brand_code,name").order("id").range(from,to));
    const brandId=new Map((allBrands??[]).map((r)=>[String(r.brand_code),r.id]));
    const existingModels=await readAllPages((from,to)=>client.from("phone_models").select("id,brand_id,model_code,name,slug,release_year,device_type,specifications_json,source_reference,verification_status,is_active,status,notes,brand:phone_brands!inner(brand_code)").order("id").range(from,to));
    const modelByKey=new Map((existingModels??[]).filter((r)=>r.model_code).map((r)=>{const relation=r.brand as unknown as {brand_code:string}|{brand_code:string}[];const brandCode=Array.isArray(relation)?relation[0]?.brand_code:relation?.brand_code;return [`${brandCode??""}:${r.model_code}`,r] as const;}));
    const newModels=[...models.values()].filter((m)=>!modelByKey.has(`${m.brand}:${m.code}`)).map((m)=>({brand_id:brandId.get(m.brand),model_code:m.code,name:m.name,slug:`${m.name.toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}-${m.code}`,release_year:Number(m.year)||null,device_type:"smartphone",specifications_json:{},source_reference:REPAIR_PRICE_SOURCE_WORKBOOK,verification_status:"needs_review",is_active:false,status:0,notes:"Model identity imported from the repair price workbook; device variants must be imported separately."}));
    note("phone_models",await upsert(client,"phone_models",newModels,"brand_id,model_code"));
    const allModels=await readAllPages((from,to)=>client.from("phone_models").select("id,brand_id,model_code,brand:phone_brands!inner(brand_code)").order("id").range(from,to));
    const modelId=new Map((allModels??[]).map((r)=>{const rel=r.brand as unknown as {brand_code:string}|{brand_code:string}[];const code=Array.isArray(rel)?rel[0]?.brand_code:rel?.brand_code;return [`${code}:${r.model_code}`,r.id] as const;}));
    // Preserve the stable source identity used by existing price lookups and upserts.
    const provenance=(sheet:string,index:number)=>({source_workbook:REPAIR_PRICE_SOURCE_WORKBOOK,source_sheet:sheet,source_row:index+2,verification_status:"pending_review",is_active:false,approved_by:null,approved_at:null});
    const repairs=sourceRows.flatMap((row,index)=>REPAIR_COMPONENT_PRICE_COLUMNS.flatMap((part)=>{
      const value=row[part.column];
      return value===null||value===""||value===undefined?[]:[{model_id:modelId.get(`${text(row.brand_code).padStart(2,"0")}:${text(row.model_code).padStart(3,"0")}`),component_code:part.code,component_name:part.name,price_inr:Number(value),notes:null,...provenance("REPAIR_NET_PRICE_WIDE",index)}];
    }));
    if(repairs.some((r)=>!r.model_id))throw new Error("A repair source row could not be linked to its brand/model. Resolve the model code mapping before committing.");
    note("repair_components",await upsert(client,"repair_components",REPAIR_COMPONENT_PRICE_COLUMNS.map((part)=>({component_code:part.code,component_name:part.name,status:1})),"component_code"));
    note("model_repair_price_tags",await upsert(client,"model_repair_price_tags",repairs,"model_id,component_code,source_workbook"));
  }

  if (batch.workbook === "DEVICE_MASTER.xlsx") {
    const brands = rows.BRAND_REGISTRY ?? [];
    note("phone_brands", await upsert(client, "phone_brands", mapWorkbookRows(batch.workbook, "BRAND_REGISTRY", brands) as Record<string, unknown>[], "brand_code"));
    const { data: dbBrands, error: brandError } = await client.from("phone_brands").select("id,brand_code");
    if (brandError) throw new Error(brandError.message);
    const brandIds = new Map((dbBrands ?? []).map((row) => [String(row.brand_code), row.id]));
    const models = (rows.PHONE_MODELS ?? []).map((row) => {
      const brandId = brandIds.get(text(row.brand_code).padStart(2, "0"));
      if (!brandId) throw new Error(`PHONE_MODELS contains unknown brand_code ${row.brand_code}. Import or correct BRAND_REGISTRY first.`);
      return { brand_id: brandId, model_code: text(row.model_code).padStart(3, "0"), name: text(row.model_name), slug: text(row.model_slug), release_year: row.launch_year ?? null, device_type: text(row.device_type), specifications_json: row.specifications_json && typeof row.specifications_json === "object" ? row.specifications_json : {}, status: asBool(row.status) ? 1 : 0, is_active: asBool(row.status), source_reference: row.source_reference ?? null, verification_status: text(row.verification_status || "needs_review"), notes: row.notes ?? null };
    });
    // Permanent brand/model allocations are authoritative; slugs may be edited.
    note("phone_models", await upsert(client, "phone_models", models, "brand_id,model_code"));
    const { data: dbModels, error: modelError } = await client.from("phone_models").select("id,model_code,brand_id,brand:phone_brands!inner(brand_code)");
    if (modelError) throw new Error(modelError.message);
    const modelIds = new Map((dbModels ?? []).map((row) => {
      const joinedBrand = row.brand as unknown as { brand_code: string } | { brand_code: string }[];
      const brandCode = Array.isArray(joinedBrand) ? joinedBrand[0]?.brand_code : joinedBrand?.brand_code;
      return [`${String(brandCode)}:${String(row.model_code)}`, row.id] as const;
    }));
    const variants = (rows.DEVICE_VARIANTS ?? []).filter((row)=>row.storage_gb!=null&&row.storage_gb!==""&&text(row.variant_code)!=="00").map((row) => {
      const brandCode = text(row.brand_code).padStart(2,"0");
      const modelCode = text(row.model_code).padStart(3,"0");
      const variantCode = text(row.variant_code).padStart(2,"0");
      const modelId = modelIds.get(`${brandCode}:${modelCode}`);
      if (!modelId) throw new Error(`DEVICE_VARIANTS contains unknown brand/model ${brandCode}/${modelCode}.`);
      const code = `${brandCode}${modelCode}${variantCode}`;
      if (text(row.device_code) !== code) throw new Error(`DEVICE_VARIANTS has inconsistent device code for ${code}.`);
      return { model_id: modelId, variant_code: variantCode, device_code: code, ram_gb: row.ram_gb ?? null, storage_gb: Number(row.storage_gb), color: text(row.colour || "Not specified"), region: row.region ?? null, sku: row.sku || code, is_active: asBool(row.status), status: asBool(row.status) ? 1 : 0, repair_enabled: asBool(row.repair_enabled), buyback_enabled: false, resale_enabled: false, original_price_inr: null, original_price_basis: null, launch_year: row.launch_year ?? null, notes: row.notes ?? null };
    });
    note("phone_variants", await upsert(client, "phone_variants", variants, "device_code"));
    note("model_price_setups", await upsert(client, "model_price_setups", (rows.DEVICE_VARIANTS ?? []).filter((row)=>row.device_code).map((row)=>({device_code:text(row.device_code),original_price_inr:row.original_price_inr??row.original_reference_price_inr??null,original_price_basis:row.original_price_basis??null,launch_year:row.launch_year??null,notes:row.notes??null,updated_at:new Date().toISOString()})), "device_code"));
  }
  if (batch.workbook === "SERVICE_PROVIDER_MASTER.xlsx") note("service_providers", await upsert(client, "service_providers", mapWorkbookRows(batch.workbook, "PROVIDERS", rows.PROVIDERS ?? []) as Record<string, unknown>[], "provider_code"));
  if (batch.workbook === "REPAIR_MASTER.xlsx") {
    note("repair_issues", await upsert(client, "repair_issues", mapWorkbookRows(batch.workbook, "REPAIR_ISSUES", rows.REPAIR_ISSUES ?? []) as Record<string, unknown>[], "issue_code"));
    note("repair_price_rules", await upsert(client, "repair_price_rules", (rows.REPAIR_PRICES ?? []).map((r) => ({ rule_key:stableRuleKey("repair",r,["device_code","issue_code","part_grade","city","provider_code","valid_from"]), device_code: text(r.device_code), issue_code: text(r.issue_code), part_type: r.part_type ?? null, part_grade: r.part_grade ?? null, part_cost_inr: r.part_cost_inr ?? null, labour_cost_inr: r.labour_cost_inr ?? null, logistics_cost_inr: r.logistics_cost_inr ?? null, margin_inr: r.margin_inr ?? null, customer_price_inr: r.customer_price_inr == null ? null : Number(r.customer_price_inr), warranty_days: r.warranty_days ?? null, city: r.city ?? null, provider_code: r.provider_code || null, valid_from: r.valid_from ?? null, valid_to: r.valid_to ?? null, verified: asBool(r.verified), status: asBool(r.status) ? 1 : 0, notes: r.notes ?? null })), "rule_key"));
    note("repair_components", await upsert(client, "repair_components", rows.REPAIR_COMPONENTS ?? [], "component_code"));
    note("repair_component_price_rules", await upsert(client, "repair_component_price_rules", (rows.REPAIR_COMPONENT_PRICES ?? []).map((r) => ({ rule_key:stableRuleKey("repair-component",r,["device_code","component_code","part_grade","city","provider_code","valid_from"]), device_code:text(r.device_code),component_code:text(r.component_code),part_number_or_description:r.part_number_or_description??null,part_grade:r.part_grade??null,part_cost_inr:r.part_cost_inr??null,labour_cost_inr:r.labour_cost_inr??null,logistics_cost_inr:r.logistics_cost_inr??null,margin_inr:r.margin_inr??null,customer_price_inr:r.customer_price_inr==null?null:Number(r.customer_price_inr),warranty_days:r.warranty_days??null,city:r.city??null,provider_code:r.provider_code||null,valid_from:r.valid_from??null,valid_to:r.valid_to??null,verified:asBool(r.verified),status:asBool(r.status)?1:0,notes:r.notes??null})), "rule_key"));
  }
  const importedRows = Object.values(count).reduce((sum, value) => sum + value, 0);
  const { error: batchError } = await client.from("import_batches").update({ status: "committed", imported_rows: importedRows, committed_at: new Date().toISOString() }).eq("id", batch.id).eq("status", "preview");
  if (batchError) throw new Error(`Data was written but the batch status could not be updated: ${batchError.message}`);
  await client.from("activity_logs").insert({ actor_id: actorId, entity_type: "import_batch", entity_id: batch.id, action: "master_workbook_imported", details: { workbook: batch.workbook, counts: count } });
  return { importedRows, counts: count };
}
