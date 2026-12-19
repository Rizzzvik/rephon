import type { SupabaseClient } from "@supabase/supabase-js";

type RuleDates = { city: string | null; valid_from: string | null; valid_to: string | null };
type RepairRule = RuleDates & { id: string; issue_code: string; customer_price_inr: number | string | null; warranty_days: number | null };
export type RepairFees = { handling_fee_inr: number; pickup_fee_inr: number; return_fee_inr: number };
export async function getRepairFees(db: SupabaseClient): Promise<RepairFees> {
  const { data, error } = await db.from("repair_pricing_settings").select("handling_fee_inr,pickup_fee_inr,return_fee_inr").eq("id", "default").maybeSingle();
  if (error) throw error;
  return { handling_fee_inr: Number(data?.handling_fee_inr ?? 0), pickup_fee_inr: Number(data?.pickup_fee_inr ?? 0), return_fee_inr: Number(data?.return_fee_inr ?? 0) };
}
const cityKey = (value: string) => value.trim().toLocaleLowerCase().replace(/\s+/g, " ");

export function chooseUniqueLiveRule<T extends RuleDates>(rules: T[], city: string | null, today: string, price: (rule: T) => unknown): T | null {
  const dated = rules.filter((rule) => (!rule.valid_from || rule.valid_from <= today) && (!rule.valid_to || rule.valid_to >= today) && price(rule) !== null && price(rule) !== undefined && Number.isFinite(Number(price(rule))) && Number(price(rule)) >= 0);
  const requestedCity = city?.trim() ? cityKey(city) : null;
  const candidates = requestedCity ? dated.filter((rule) => rule.city && cityKey(rule.city) === requestedCity) : [];
  const selected = candidates.length ? candidates : dated.filter((rule) => rule.city === null);
  return selected.length === 1 ? selected[0] : null;
}

export async function getRepairPricesFromWorkbook(db: SupabaseClient, input: { deviceCode: string; modelId?: string; issueCodes: string[]; city: string | null; today?: string }) {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const hasDeviceCode = /^\d{7}$/.test(input.deviceCode);
  const hasModelId = /^[0-9a-f-]{36}$/i.test(input.modelId ?? "");
  if ((!hasDeviceCode && !hasModelId) || !input.issueCodes.length) return new Map<string, RepairRule>();
  let rows: RepairRule[] = [];
  if (hasDeviceCode) {
    const { data, error } = await db.from("repair_price_rules").select("id,issue_code,customer_price_inr,warranty_days,city,valid_from,valid_to").eq("device_code", input.deviceCode).in("issue_code", input.issueCodes).eq("status", 1).not("customer_price_inr", "is", null);
    if (error) throw error;
    rows = (data ?? []) as RepairRule[];
  }
  const result = new Map<string, RepairRule>();
  for (const issueCode of input.issueCodes) {
    const matching = chooseUniqueLiveRule(rows.filter((row) => row.issue_code === issueCode), input.city, today, (row) => row.customer_price_inr);
    if (matching) result.set(issueCode, matching);
  }

  const missingIssues = input.issueCodes.filter((issueCode) => !result.has(issueCode));
  if (hasDeviceCode && missingIssues.length) {
    const { data: components, error: componentError } = await db.from("repair_components")
      .select("component_code,related_issue_code").eq("status", 1).in("related_issue_code", missingIssues);
    if (componentError) throw componentError;
    const componentIssue = new Map((components ?? []).map((row) => [row.component_code, row.related_issue_code]));
    const componentCodes = [...componentIssue.keys()];
    if (componentCodes.length) {
      const { data: componentRows, error: componentPriceError } = await db.from("repair_component_price_rules")
        .select("id,component_code,customer_price_inr,warranty_days,city,valid_from,valid_to")
        .eq("device_code", input.deviceCode).in("component_code", componentCodes).eq("status", 1).not("customer_price_inr", "is", null);
      if (componentPriceError) throw componentPriceError;
      for (const issueCode of missingIssues) {
        const issueRows = (componentRows ?? []).filter((row) => componentIssue.get(row.component_code) === issueCode);
        const matching = chooseUniqueLiveRule(issueRows as Array<RepairRule & { component_code: string }>, input.city, today, (row) => row.customer_price_inr);
        if (matching) result.set(issueCode, { ...matching, issue_code: issueCode, id: "" });
      }
    }
  }

  // The wide repair workbook prices models, so a storage variant is optional.
  const stillMissingIssues = input.issueCodes.filter((issueCode) => !result.has(issueCode));
  if (stillMissingIssues.length) {
    let modelId = hasModelId ? input.modelId : undefined;
    if (!modelId && hasDeviceCode) {
      const { data: variant, error: variantError } = await db.from("phone_variants")
        .select("model_id").eq("device_code", input.deviceCode).eq("repair_enabled", true).eq("status", 1).maybeSingle();
      if (variantError) throw variantError;
      modelId = variant?.model_id;
    }
    if (modelId) {
      const { data: components, error: componentsError } = await db.from("repair_components")
        .select("component_code,related_issue_code").eq("status", 1);
      if (componentsError) throw componentsError;
      const relevantComponents = (components ?? []).filter((row) => stillMissingIssues.includes(row.component_code) || !!row.related_issue_code && stillMissingIssues.includes(row.related_issue_code));
      const componentCodes = relevantComponents.map((row) => row.component_code);
      if (componentCodes.length) {
        const { data: tags, error: tagsError } = await db.from("model_repair_price_tags")
          .select("id,component_code,price_inr,source_workbook,source_sheet")
          .eq("model_id", modelId)
          .eq("source_workbook", "REPHON_24X7_COMPLETE_MODEL_CATALOGUE_2019_2026.xlsx")
          .in("source_sheet", ["REPAIR_NET_PRICE_WIDE", "REPAIR_PART_NET_TAGS", "REPAIR_PART_PRICES"])
          .in("component_code", componentCodes)
          .not("price_inr", "is", null);
        if (tagsError) throw tagsError;
        for (const issueCode of stillMissingIssues) {
          const matching = (tags ?? []).filter((tag) => relevantComponents.some((part) => part.component_code === tag.component_code && (part.component_code === issueCode || part.related_issue_code === issueCode)) && Number.isFinite(Number(tag.price_inr)) && Number(tag.price_inr) >= 0);
          if (matching.length === 1) {
            const tag = matching[0];
            result.set(issueCode, { id: "", issue_code: issueCode, customer_price_inr: tag.price_inr, warranty_days: null, city: null, valid_from: null, valid_to: null });
          }
        }
      }
    }
  }
  if (result.size) {
    let modelId = hasModelId ? input.modelId : undefined;
    if (!modelId && hasDeviceCode) {
      const { data: selected, error: selectedError } = await db.from("phone_variants").select("model_id").eq("device_code", input.deviceCode).maybeSingle();
      if (selectedError) throw selectedError;
      modelId = selected?.model_id;
    }
    const { data: model, error: modelError } = modelId ? await db.from("phone_models").select("brand_id").eq("id", modelId).maybeSingle() : { data: null, error: null };
    if (modelError) throw modelError;
    const brandId = model?.brand_id;
    const { data: components, error: mappingError } = await db.from("repair_components")
      .select("component_code,related_issue_code").eq("status", 1).in("related_issue_code", [...result.keys()]);
    if (mappingError) throw mappingError;
    const byIssue = new Map<string, string[]>();
    for (const part of components ?? []) if (part.related_issue_code) byIssue.set(part.related_issue_code, [...(byIssue.get(part.related_issue_code) ?? []), part.component_code]);
    const scopes = ["scope_type.eq.all", ...(brandId ? [`brand_id.eq.${brandId}`] : []), ...(modelId ? [`model_id.eq.${modelId}`] : [])];
    const { data: adjustments, error: adjustmentError } = await db.from("repair_price_adjustments")
      .select("scope_type,brand_id,model_id,component_code,amount_type,amount_value").eq("active", true).or(scopes.join(","));
    if (adjustmentError) throw adjustmentError;
    for (const [issueCode, rule] of result) {
      const base = Number(rule.customer_price_inr);
      const mappedParts = byIssue.get(issueCode) ?? [];
      const component = mappedParts.length === 1 ? mappedParts[0] : null;
      let fixed = 0; let percent = 0;
      for (const adjustment of adjustments ?? []) {
        if (adjustment.scope_type === "brand" && adjustment.brand_id !== brandId) continue;
        if (adjustment.scope_type === "model" && adjustment.model_id !== modelId) continue;
        if (adjustment.component_code && adjustment.component_code !== component) continue;
        if (adjustment.amount_type === "fixed") fixed += Number(adjustment.amount_value);
        else percent += Number(adjustment.amount_value);
      }
      result.set(issueCode, { ...rule, customer_price_inr: Math.round((base * (1 + percent / 100) + fixed) * 100) / 100 });
    }
  }
  return result;
}

