import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { REPAIR_COMPONENT_PRICE_COLUMNS, WORKBOOKS, type ImportWorkbook } from "@/lib/imports/workbooks";

export const dynamic = "force-dynamic";
const SUPPORTED_EXPORTS = ["DEVICE_MASTER.xlsx", "REPAIR_MASTER.xlsx", "SERVICE_PROVIDER_MASTER.xlsx", "REPAIR_PRICE_MASTER.xlsx"] as const;
type Context = { params: Promise<{ workbook: string }> };
const headers: Record<string, string[]> = {
  BRAND_REGISTRY: ["brand_code", "brand_name", "brand_slug", "product_category", "status", "notes"],
  PHONE_MODELS: ["brand_code", "model_code", "brand_name", "model_name", "model_slug", "launch_year", "device_type", "specifications_json", "status", "source_reference", "verification_status", "notes"],
  DEVICE_VARIANTS: ["device_code", "brand_code", "model_code", "variant_code", "brand_name", "model_name", "ram_gb", "storage_gb", "colour", "region", "sku", "status", "repair_enabled", "notes"],
  REPAIR_ISSUES: ["issue_code", "issue_name", "issue_category", "description", "status"],
  REPAIR_PRICES: ["device_code", "issue_code", "part_type", "part_grade", "part_cost_inr", "labour_cost_inr", "logistics_cost_inr", "margin_inr", "customer_price_inr", "warranty_days", "city", "provider_code", "valid_from", "valid_to", "verified", "status", "notes"],
  REPAIR_COMPONENTS: ["component_code", "component_name", "related_issue_code", "pricing_basis", "notes", "status"],
  REPAIR_COMPONENT_PRICES: ["device_code", "component_code", "part_number_or_description", "part_grade", "part_cost_inr", "labour_cost_inr", "logistics_cost_inr", "margin_inr", "customer_price_inr", "warranty_days", "city", "provider_code", "valid_from", "valid_to", "verified", "status", "notes"],
  REPAIR_NET_PRICE_WIDE: ["brand_code", "brand_name", "model_code", "model_name", ...REPAIR_COMPONENT_PRICE_COLUMNS.map((part) => part.column)],
  PROVIDERS: ["provider_code", "business_name", "provider_type", "contact_person", "phone_e164", "email", "city", "area", "full_address", "services_offered", "working_hours", "status", "notes"],
};

function addSheet(book: ExcelJS.Workbook, name: string, records: Record<string, unknown>[]) {
  const columns = headers[name];
  const sheet = book.addWorksheet(name);
  sheet.addRow(columns);
  for (const record of records) sheet.addRow(columns.map((column) => record[column] ?? null));
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

export async function GET(_request: Request, { params }: Context) {
  try {
    await requireStaff(["admin", "super_admin", "repair_admin", "catalogue_manager"], "imports.manage");
    const { workbook: encoded } = await params;
    const workbook = decodeURIComponent(encoded) as ImportWorkbook;
    if (!WORKBOOKS.includes(workbook) || !SUPPORTED_EXPORTS.includes(workbook as typeof SUPPORTED_EXPORTS[number])) {
      return NextResponse.json({ error: "Unsupported repair or phone catalogue export." }, { status: 404 });
    }
    const db = createSupabaseServerClient();
    const out = new ExcelJS.Workbook();
    out.creator = "REPHON 24X7";
    out.created = new Date();
    const load = async (table: string, select = "*"): Promise<Array<Record<string, unknown>>> => {
      const rows: Array<Record<string, unknown>> = [];
      for (let from = 0; ; from += 500) {
        const { data, error } = await db.from(table).select(select).range(from, from + 499);
        if (error) throw error;
        rows.push(...(data ?? []) as unknown as Array<Record<string, unknown>>);
        if (!data || data.length < 500) return rows;
      }
    };
    if (workbook !== "REPAIR_PRICE_MASTER.xlsx") out.addWorksheet("START_HERE").addRows([["topic", "instruction"], ["Export", "Generated from the live REPHON 24X7 database."], ["Scope", "Phone catalogue and repair operations only."], ["Source", "PostgreSQL is the live source of truth."]]);

    if (workbook === "DEVICE_MASTER.xlsx") {
      const brands = await load("phone_brands");
      addSheet(out, "BRAND_REGISTRY", brands.map((b) => ({ brand_code: b.brand_code, brand_name: b.name, brand_slug: b.slug, product_category: b.product_category, status: b.status, notes: b.notes })));
      const models = await load("phone_models", "*,brand:phone_brands!inner(brand_code,name)");
      addSheet(out, "PHONE_MODELS", models.map((m) => { const rel = m.brand as { brand_code: string; name: string } | { brand_code: string; name: string }[]; const b = Array.isArray(rel) ? rel[0] : rel; return { brand_code: b.brand_code, model_code: m.model_code, brand_name: b.name, model_name: m.name, model_slug: m.slug, launch_year: m.release_year, device_type: m.device_type, specifications_json: JSON.stringify(m.specifications_json ?? {}), status: m.status, source_reference: m.source_reference, verification_status: m.verification_status, notes: m.notes }; }));
      const variants = await load("phone_variants", "*,model:phone_models!inner(model_code,name,brand:phone_brands!inner(brand_code,name))");
      addSheet(out, "DEVICE_VARIANTS", variants.map((v) => { const m = v.model as { model_code: string; name: string; brand: { brand_code: string; name: string } | { brand_code: string; name: string }[] }; const b = Array.isArray(m.brand) ? m.brand[0] : m.brand; return { device_code: v.device_code, brand_code: b.brand_code, model_code: m.model_code, variant_code: v.variant_code, brand_name: b.name, model_name: m.name, ram_gb: v.ram_gb, storage_gb: v.storage_gb, colour: v.color, region: v.region, sku: v.sku, status: v.status, repair_enabled: v.repair_enabled, notes: v.notes }; }));
    } else if (workbook === "REPAIR_MASTER.xlsx") {
      addSheet(out, "REPAIR_ISSUES", await load("repair_issues"));
      addSheet(out, "REPAIR_PRICES", await load("repair_price_rules"));
      addSheet(out, "REPAIR_COMPONENTS", await load("repair_components"));
      addSheet(out, "REPAIR_COMPONENT_PRICES", await load("repair_component_price_rules"));
    } else if (workbook === "REPAIR_PRICE_MASTER.xlsx") {
      const rows = await load("model_repair_price_tags", "price_inr,component_code,model:phone_models!inner(model_code,name,brand:phone_brands!inner(brand_code,name))");
      const models = new Map<string, Record<string, unknown>>();
      for (const row of rows) {
        const m = row.model as { model_code: string; name: string; brand: { brand_code: string; name: string } | { brand_code: string; name: string }[] };
        const b = Array.isArray(m.brand) ? m.brand[0] : m.brand;
        const key = `${b.brand_code}:${m.model_code}`;
        const model = models.get(key) ?? { brand_code: b.brand_code, brand_name: b.name, model_code: m.model_code, model_name: m.name };
        const part = REPAIR_COMPONENT_PRICE_COLUMNS.find((entry) => entry.code === row.component_code);
        if (part) model[part.column] = row.price_inr;
        models.set(key, model);
      }
      addSheet(out, "REPAIR_NET_PRICE_WIDE", [...models.values()]);
    } else {
      addSheet(out, "PROVIDERS", await load("service_providers"));
    }

    const buffer = await out.xlsx.writeBuffer();
    return new NextResponse(new Uint8Array(buffer), { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="${workbook.replace(".xlsx", "-export.xlsx")}"`, "cache-control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Export failed";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : message.includes("not configured") ? 503 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
