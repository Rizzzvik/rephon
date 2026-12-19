import { NextResponse } from "next/server";
import { getStaffProviderCodes, requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user, role } = await requireStaff(["admin", "super_admin", "repair_admin", "provider_staff"]);
    if (role === "provider_staff") {
      if (!(await getStaffProviderCodes(user.id)).length) return NextResponse.json({ error: "No active shop is assigned to this account." }, { status: 403 });
    }
    const db = createSupabaseServerClient();
    const [repairs, components, workbookPrices] = await Promise.all([
      db.from("repair_price_rules").select("id,rule_key,device_code,issue_code,part_type,customer_price_inr,warranty_days,city,verified,status,valid_from,valid_to,created_at").order("created_at", { ascending: false }).limit(500),
      db.from("repair_component_price_rules").select("id,rule_key,device_code,component_code,customer_price_inr,warranty_days,city,verified,status,approved_at,created_at").order("created_at", { ascending: false }).limit(500),
      db.from("model_repair_price_tags").select("id,component_code,component_name,price_inr,source_workbook,source_sheet,source_row,verification_status,is_active,created_at,model:phone_models!inner(name,model_code,brand:phone_brands!inner(name,brand_code))").order("created_at", { ascending: false }).limit(500),
    ]);
    const error = [repairs.error, components.error, workbookPrices.error].find(Boolean);
    if (error) throw error;
    return NextResponse.json({ data: { repairRules: repairs.data ?? [], componentRules: components.data ?? [], workbookPrices: workbookPrices.data ?? [] }, canManage: role !== "provider_staff" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Repair pricing unavailable";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Repair pricing is temporarily unavailable." }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const { user, role } = await requireStaff(["admin", "super_admin", "repair_admin"]);
    const body = await request.json() as { kind?: unknown; id?: unknown; approved?: unknown };
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || typeof body.approved !== "boolean" || !["repair", "component"].includes(String(body.kind))) {
      return NextResponse.json({ error: "Choose a repair price record and approval state." }, { status: 400 });
    }
    if (!["admin", "super_admin", "repair_admin"].includes(role)) return NextResponse.json({ error: "Your role cannot approve repair pricing." }, { status: 403 });
    const db = createSupabaseServerClient();
    const isComponent = body.kind === "component";
    const table = isComponent ? "repair_component_price_rules" : "repair_price_rules";
    const now = new Date().toISOString();
    const values = { verified: body.approved, status: body.approved ? 1 : 0, ...(isComponent ? { approved_by: body.approved ? user.id : null, approved_at: body.approved ? now : null } : {}), updated_at: now };
    const { data, error } = await db.from(table).update(values).eq("id", body.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Repair price record not found." }, { status: 404 });
    await db.from("activity_logs").insert({ actor_id: user.id, entity_type: `repair_pricing_${body.kind}`, entity_id: data.id, action: body.approved ? "repair_price_approved" : "repair_price_deactivated", details: { kind: body.kind } });
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Repair price update unavailable";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Repair price record could not be updated." }, { status });
  }
}
