import type { SupabaseClient } from "@supabase/supabase-js";
import type { ImportIssue, ParsedWorkbook } from "./workbooks";

const value = (item: unknown) => String(item ?? "").trim();

async function values(client: SupabaseClient, table: string, column: string) {
  const { data, error } = await client.from(table).select(column).limit(10000);
  if (error) throw error;
  return new Set((data ?? []).map((row) => String((row as unknown as Record<string, unknown>)[column] ?? "")));
}

export async function validateWorkbookReferences(parsed: ParsedWorkbook, client: SupabaseClient): Promise<ImportIssue[]> {
  const issues: ImportIssue[] = [];
  const add = (sheet: string, row: number, field: string, message: string, data: Record<string, unknown>) => issues.push({ sheet, row, severity: "error", field, message, data });
  const existingBrandResult = await client.from("phone_brands").select("brand_code,name").limit(10000);
  if (existingBrandResult.error) throw existingBrandResult.error;
  const existingBrandNames = new Map((existingBrandResult.data ?? []).map((row) => [String(row.brand_code ?? ""), String(row.name ?? "").trim().toLowerCase()]));
  const existingModelResult = await client.from("phone_models").select("model_code,name,slug,brand:phone_brands!inner(brand_code)").limit(20000);
  if (existingModelResult.error) throw existingModelResult.error;
  const modelRefs = new Set<string>();
  const modelNames = new Map<string, string>();
  for (const row of existingModelResult.data ?? []) {
    const relation = row.brand as unknown as { brand_code: string } | { brand_code: string }[];
    const brandCode = Array.isArray(relation) ? relation[0]?.brand_code : relation?.brand_code;
    const key = `${brandCode}:${row.model_code}`;
    modelRefs.add(key);
    modelNames.set(key, String(row.name ?? "").trim().toLowerCase());
  }

  const brandNamesByCode = new Map<string, string>();
  const incomingBrands = new Set<string>();
  const brandRows = parsed.rows.BRAND_REGISTRY ?? [];
  brandRows.forEach((row, index) => {
    const code = value(row.brand_code).padStart(2, "0");
    const name = value(row.brand_name);
    if (!/^\d{2}$/.test(code)) add("BRAND_REGISTRY", index + 2, "brand_code", "brand_code must be exactly two digits.", row);
    const previous = brandNamesByCode.get(code);
    if (previous && previous.toLowerCase() !== name.toLowerCase()) add("BRAND_REGISTRY", index + 2, "brand_code", `Brand code ${code} is assigned to multiple brand names.`, row);
    const existing = existingBrandNames.get(code);
    if (existing && existing !== name.toLowerCase()) add("BRAND_REGISTRY", index + 2, "brand_code", `Permanent brand code ${code} is already assigned to a different brand.`, row);
    brandNamesByCode.set(code, name);
    incomingBrands.add(code);
  });

  const sourceRows = parsed.workbook === "REPAIR_PRICE_MASTER.xlsx" ? parsed.rows.REPAIR_NET_PRICE_WIDE ?? [] : [];
  const sourceBrandNames = new Map<string, string>();
  const incomingModels = new Set<string>();
  const checkModel = (row: Record<string, unknown>, index: number, sheet: string, modelNameField: string, brandNameField: string, brandCodeField: string, modelCodeField: string) => {
    const brand = value(row[brandCodeField]).padStart(2, "0");
    const model = value(row[modelCodeField]).padStart(3, "0");
    const brandName = value(row[brandNameField]).toLowerCase();
    const modelName = value(row[modelNameField]).toLowerCase();
    if (!/^\d{2}$/.test(brand)) add(sheet, index + 2, brandCodeField, "brand_code must be exactly two digits.", row);
    if (!/^\d{3}$/.test(model) || model === "000") add(sheet, index + 2, modelCodeField, "model_code must be 001–999.", row);
    const knownBrand = existingBrandNames.get(brand);
    if (knownBrand && knownBrand !== brandName) add(sheet, index + 2, brandCodeField, `Permanent brand code ${brand} is already assigned to a different brand.`, row);
    const sourceBrand = sourceBrandNames.get(brand);
    if (sourceBrand && sourceBrand !== brandName) add(sheet, index + 2, brandCodeField, `Source brand code ${brand} is assigned to multiple brand names.`, row);
    sourceBrandNames.set(brand, brandName);
    incomingBrands.add(brand);
    const key = `${brand}:${model}`;
    if (incomingModels.has(key) && modelNames.get(key) !== modelName) add(sheet, index + 2, modelCodeField, `Model code ${key} is assigned to different model names.`, row);
    const existingName = modelNames.get(key);
    if (existingName && existingName !== modelName) add(sheet, index + 2, modelCodeField, `Permanent model code ${key} is already assigned to a different model name.`, row);
    incomingModels.add(key);
    modelNames.set(key, modelName);
  };

  brandRows.forEach((row, index) => {
    const code = value(row.brand_code).padStart(2, "0");
    const existing = existingBrandNames.get(code);
    if (existing && existing !== value(row.brand_name).toLowerCase()) add("BRAND_REGISTRY", index + 2, "brand_code", `Permanent brand code ${code} is already assigned to a different brand.`, row);
  });
  const modelRows = parsed.rows.PHONE_MODELS ?? [];
  modelRows.forEach((row, index) => checkModel(row, index, "PHONE_MODELS", "model_name", "brand_name", "brand_code", "model_code"));
  sourceRows.forEach((row, index) => checkModel(row, index, "REPAIR_NET_PRICE_WIDE", "model_name", "brand_name", "brand_code", "model_code"));

  const knownBrands = new Set([...existingBrandNames.keys(), ...incomingBrands]);
  const allModels = new Set([...modelRefs, ...incomingModels]);
  const variants = parsed.rows.DEVICE_VARIANTS ?? [];
  variants.forEach((row, index) => {
    const brand = value(row.brand_code).padStart(2, "0");
    const model = value(row.model_code).padStart(3, "0");
    const variant = value(row.variant_code).padStart(2, "0");
    if (!knownBrands.has(brand)) add("DEVICE_VARIANTS", index + 2, "brand_code", `Unknown brand_code ${brand}.`, row);
    if (!/^\d{3}$/.test(model) || model === "000") add("DEVICE_VARIANTS", index + 2, "model_code", "model_code must be 001–999.", row);
    if (!/^\d{2}$/.test(variant)) add("DEVICE_VARIANTS", index + 2, "variant_code", "variant_code must contain two digits.", row);
    if (!allModels.has(`${brand}:${model}`)) add("DEVICE_VARIANTS", index + 2, "model_code", `Unknown brand/model ${brand}/${model}. Import the matching model first.`, row);
    const expected = `${brand}${model}${variant}`;
    if (value(row.device_code) !== expected) add("DEVICE_VARIANTS", index + 2, "device_code", `Device code must match brand/model/variant as ${expected}.`, row);
  });

  const deviceCodes = await values(client, "phone_variants", "device_code");
  variants.forEach((row) => deviceCodes.add(value(row.device_code)));
  const issueCodes = await values(client, "repair_issues", "issue_code");
  (parsed.rows.REPAIR_ISSUES ?? []).forEach((row) => issueCodes.add(value(row.issue_code)));
  const componentCodes = await values(client, "repair_components", "component_code");
  (parsed.rows.REPAIR_COMPONENTS ?? []).forEach((row) => componentCodes.add(value(row.component_code)));
  const providerCodes = await values(client, "service_providers", "provider_code");
  (parsed.rows.PROVIDERS ?? []).forEach((row) => providerCodes.add(value(row.provider_code)));

  (parsed.rows.REPAIR_PRICES ?? []).forEach((row, index) => {
    if (!deviceCodes.has(value(row.device_code))) add("REPAIR_PRICES", index + 2, "device_code", `Unknown device_code ${row.device_code}. Import DEVICE_MASTER first.`, row);
    if (!issueCodes.has(value(row.issue_code))) add("REPAIR_PRICES", index + 2, "issue_code", `Unknown issue_code ${row.issue_code}. Add REPAIR_ISSUES first.`, row);
    if (row.provider_code && !providerCodes.has(value(row.provider_code))) add("REPAIR_PRICES", index + 2, "provider_code", `Unknown provider_code ${row.provider_code}. Import SERVICE_PROVIDER_MASTER first.`, row);
  });
  (parsed.rows.REPAIR_COMPONENT_PRICE_RULES ?? parsed.rows.REPAIR_COMPONENT_PRICES ?? []).forEach((row, index) => {
    if (!deviceCodes.has(value(row.device_code))) add("REPAIR_COMPONENT_PRICES", index + 2, "device_code", `Unknown device_code ${row.device_code}. Import DEVICE_MASTER first.`, row);
    if (!componentCodes.has(value(row.component_code))) add("REPAIR_COMPONENT_PRICES", index + 2, "component_code", `Unknown component_code ${row.component_code}. Import REPAIR_COMPONENTS first.`, row);
    if (row.provider_code && !providerCodes.has(value(row.provider_code))) add("REPAIR_COMPONENT_PRICES", index + 2, "provider_code", `Unknown provider_code ${row.provider_code}. Import SERVICE_PROVIDER_MASTER first.`, row);
  });
  return issues;
}
