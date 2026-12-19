import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function loadAll(table: "repair_price_adjustments" | "phone_brands" | "phone_models", columns: string) {
  const db = createSupabaseServerClient();
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 500) {
    const { data, error } = await db.from(table).select(columns).order("id").range(from, from + 499);
    if (error) throw error;
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < 500) return rows;
  }
}
const fail = (error: unknown) => {
  const message = error instanceof Error ? error.message : "Pricing unavailable";
  return NextResponse.json({ error: message === "Authentication required" || message.includes("authorised") ? message : "Pricing settings could not be saved." }, { status: message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503 });
};

export async function GET() {
  try {
    await requireStaff(["admin", "super_admin", "repair_admin"]);
    const db = createSupabaseServerClient();
    const [fees, adjustments, brands, models, components] = await Promise.all([
      db.from("repair_pricing_settings").select("handling_fee_inr,pickup_fee_inr,return_fee_inr").eq("id", "default").maybeSingle(),
      loadAll("repair_price_adjustments", "id,scope_type,brand_id,model_id,component_code,amount_type,amount_value,active,created_at"),
      loadAll("phone_brands", "id,brand_code,name"),
      loadAll("phone_models", "id,brand_id,model_code,name"),
      db.from("repair_components").select("component_code,component_name").eq("status", 1).order("component_name"),
    ]);
    const error = [fees.error, components.error].find(Boolean);
    if (error) throw error;
    return NextResponse.json({ data: { fees: fees.data ?? { handling_fee_inr: 0, pickup_fee_inr: 0, return_fee_inr: 0 }, adjustments, brands, models, components: components.data ?? [] } });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const { user } = await requireStaff(["admin", "super_admin", "repair_admin"]);
    const body = await request.json() as Record<string, unknown>;
    const db = createSupabaseServerClient();
    if (body.kind === "fees") {
      const values = [body.handling_fee_inr, body.pickup_fee_inr, body.return_fee_inr].map(Number);
      if (values.some((value) => !Number.isFinite(value) || value < 0 || value > 100000)) return NextResponse.json({ error: "Enter valid non-negative charges up to ₹1,00,000." }, { status: 400 });
      const { error } = await db.from("repair_pricing_settings").upsert({ id: "default", handling_fee_inr: values[0], pickup_fee_inr: values[1], return_fee_inr: values[2], updated_by: user.id, updated_at: new Date().toISOString() });
      if (error) throw error;
      await db.from("activity_logs").insert({ actor_id: user.id, entity_type: "repair_pricing_settings", action: "fees_updated", details: { handling: values[0], pickup: values[1], return: values[2] } });
      return NextResponse.json({ ok: true });
    }
    if (body.kind !== "adjustment") return NextResponse.json({ error: "Choose a pricing change." }, { status: 400 });
    const scope = String(body.scope_type ?? "");
    const amountType = String(body.amount_type ?? "");
    const amount = Number(body.amount_value);
    const component = body.component_code === null || body.component_code === "" ? null : String(body.component_code);
    const ids = scope === "model" && Array.isArray(body.model_ids) ? body.model_ids : [];
    const brandId = scope === "brand" ? String(body.brand_id ?? "") : null;
    if (!["all", "brand", "model"].includes(scope) || !["fixed", "percent"].includes(amountType) || !Number.isFinite(amount) || amount <= 0 || amount > (amountType === "percent" ? 100 : 100000) || (scope === "brand" && !uuid.test(brandId ?? "")) || (scope === "model" && (!ids.length || ids.length > 100 || ids.some((id) => typeof id !== "string" || !uuid.test(id)))) || (component !== null && !/^[A-Z0-9]{2,20}$/.test(component))) return NextResponse.json({ error: "Check the target, part, and increase amount." }, { status: 400 });
    const targets = scope === "all" ? [null] : scope === "brand" ? [brandId] : [...new Set(ids as string[])];
    const table = scope === "brand" ? "phone_brands" : "phone_models";
    if (scope !== "all") {
      const { data, error } = await db.from(table).select("id").in("id", targets as string[]);
      if (error) throw error;
      if ((data ?? []).length !== targets.length) return NextResponse.json({ error: "A selected brand or phone was not found." }, { status: 400 });
    }
    if (component) {
      const { data } = await db.from("repair_components").select("component_code").eq("component_code", component).eq("status", 1).maybeSingle();
      if (!data) return NextResponse.json({ error: "Selected repair part was not found." }, { status: 400 });
    }
    for (const target of targets) {
      let query = db.from("repair_price_adjustments").select("id").eq("scope_type", scope);
      query = scope === "brand" ? query.eq("brand_id", target) : scope === "model" ? query.eq("model_id", target) : query.is("brand_id", null).is("model_id", null);
      query = component ? query.eq("component_code", component) : query.is("component_code", null);
      const { data: existing, error: lookupError } = await query.maybeSingle();
      if (lookupError) throw lookupError;
      const values = { scope_type: scope, brand_id: scope === "brand" ? target : null, model_id: scope === "model" ? target : null, component_code: component, amount_type: amountType, amount_value: amount, active: true, created_by: user.id, updated_at: new Date().toISOString() };
      const result = existing ? await db.from("repair_price_adjustments").update(values).eq("id", existing.id) : await db.from("repair_price_adjustments").insert(values);
      if (result.error) throw result.error;
    }
    await db.from("activity_logs").insert({ actor_id: user.id, entity_type: "repair_price_adjustments", action: "adjustment_saved", details: { scope, targets, component, amountType, amount } });
    return NextResponse.json({ ok: true, updated: targets.length });
  } catch (error) { return fail(error); }
}

export async function DELETE(request: Request) {
  try {
    const { user } = await requireStaff(["admin", "super_admin", "repair_admin"]);
    const id = new URL(request.url).searchParams.get("id") ?? "";
    if (!uuid.test(id)) return NextResponse.json({ error: "Choose a price adjustment." }, { status: 400 });
    const db = createSupabaseServerClient();
    const { error } = await db.from("repair_price_adjustments").delete().eq("id", id);
    if (error) throw error;
    await db.from("activity_logs").insert({ actor_id: user.id, entity_type: "repair_price_adjustments", entity_id: id, action: "adjustment_removed", details: {} });
    return NextResponse.json({ ok: true });
  } catch (error) { return fail(error); }
}
