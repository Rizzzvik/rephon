import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireStaff(["catalogue_manager"], "catalogue.manage");
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80).replace(/[,%()_*]/g, " ");
    let query = createSupabaseServerClient().from("phone_variants")
      .select("id,device_code,variant_code,storage_gb,ram_gb,color,region,status,repair_enabled,model:phone_models!inner(id,name,model_code,device_type,verification_status,status,brand:phone_brands!inner(name,brand_code,status))")
      .order("device_code").limit(300);
    if (q) query = query.or(`device_code.eq.${q.replace(/[^0-9]/g, "")},color.ilike.%${q}%`);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ data: data ?? [] });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Catalogue unavailable";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Device master is temporarily unavailable." }, { status });
  }
}

export async function PATCH(request: Request) {
  try {
    const { user } = await requireStaff(["catalogue_manager"], "catalogue.manage");
    const body = await request.json() as { id?: unknown; repairEnabled?: unknown; status?: unknown };
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id)) {
      return NextResponse.json({ error: "Choose a valid device variant." }, { status: 400 });
    }
    if (typeof body.repairEnabled !== "boolean" && body.status !== 0 && body.status !== 1) {
      return NextResponse.json({ error: "Choose a repair eligibility or active status." }, { status: 400 });
    }
    const patch = {
      ...(typeof body.repairEnabled === "boolean" ? { repair_enabled: body.repairEnabled } : {}),
      ...(body.status === 0 || body.status === 1 ? { status: body.status, is_active: body.status === 1 } : {}),
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await createSupabaseServerClient().from("phone_variants")
      .update(patch).eq("id", body.id).select("id").maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ error: "Device variant not found." }, { status: 404 });
    await createSupabaseServerClient().from("activity_logs").insert({ actor_id: user.id, entity_type: "catalogue_variant", entity_id: data.id, action: "repair_catalogue_updated", details: patch });
    return NextResponse.json({ data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Catalogue update failed";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Device variant could not be updated." }, { status });
  }
}
