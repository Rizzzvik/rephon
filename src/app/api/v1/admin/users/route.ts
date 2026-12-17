import { NextResponse } from "next/server";
import { requireStaff } from "@/lib/auth/staff";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
const roles = ["admin", "super_admin", "sales_admin", "repair_admin", "catalogue_manager", "inventory_manager", "location_manager", "support_agent", "inspector", "provider_staff"] as const;

export async function GET() {
  try {
    await requireStaff(["super_admin"]);
    const db = createSupabaseServerClient();
    const [{ data: staff, error }, users, memberships, providers] = await Promise.all([
      db.from("staff_roles").select("user_id,role,created_at").order("created_at"),
      createSupabaseAdminClient().auth.admin.listUsers({ page: 1, perPage: 1000 }),
      db.from("provider_staff_memberships").select("user_id,provider_code").eq("active", true),
      db.from("service_providers").select("provider_code,business_name,city,area").eq("status", 1).order("business_name"),
    ]);
    if (error) throw error;
    if (users.error) throw users.error;
    if (memberships.error) throw memberships.error;
    if (providers.error) throw providers.error;
    const byId = new Map(users.data.users.map((user) => [user.id, user]));
    const providerByUser = new Map((memberships.data ?? []).map((membership) => [membership.user_id, membership.provider_code]));
    return NextResponse.json({
      data: (staff ?? []).map((item) => ({
        id: item.user_id,
        role: item.role,
        createdAt: item.created_at,
        email: byId.get(item.user_id)?.email ?? "Email unavailable",
        lastSignInAt: byId.get(item.user_id)?.last_sign_in_at ?? null,
        providerCode: providerByUser.get(item.user_id) ?? null,
      })),
      providers: providers.data ?? [],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Staff directory unavailable";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Admin user directory is temporarily unavailable." }, { status });
  }
}

export async function PUT(request: Request) {
  try {
    const { user } = await requireStaff(["super_admin"]);
    const body = await request.json() as { id?: unknown; role?: unknown; providerCode?: unknown };
    if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/i.test(body.id) || !roles.includes(body.role as typeof roles[number])) {
      return NextResponse.json({ error: "Choose a valid user and staff role." }, { status: 400 });
    }
    const providerCode = typeof body.providerCode === "string" ? body.providerCode.trim().toUpperCase() : "";
    if (body.role === "provider_staff" && !/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(providerCode)) {
      return NextResponse.json({ error: "Choose a shop for this provider staff account." }, { status: 400 });
    }
    const db = createSupabaseServerClient();
    const { data: current } = await db.from("staff_roles").select("role").eq("user_id", body.id).maybeSingle();
    if (current?.role === "super_admin" && body.role !== "super_admin") {
      const { count, error } = await db.from("staff_roles").select("user_id", { count: "exact", head: true }).eq("role", "super_admin");
      if (error) throw error;
      if ((count ?? 0) <= 1) return NextResponse.json({ error: "At least one super admin must remain." }, { status: 409 });
    }
    if (body.role === "provider_staff") {
      const { data: provider, error: providerError } = await db.from("service_providers").select("provider_code").eq("provider_code", providerCode).eq("status", 1).maybeSingle();
      if (providerError) throw providerError;
      if (!provider) return NextResponse.json({ error: "Choose an active service provider." }, { status: 400 });
      const { error: deactivateError } = await db.from("provider_staff_memberships").update({ active: false }).eq("user_id", body.id);
      if (deactivateError) throw deactivateError;
      const { error: membershipError } = await db.from("provider_staff_memberships").upsert({ user_id: body.id, provider_code: providerCode, active: true }, { onConflict: "provider_code,user_id" });
      if (membershipError) throw membershipError;
    } else {
      const { error: membershipError } = await db.from("provider_staff_memberships").update({ active: false }).eq("user_id", body.id);
      if (membershipError) throw membershipError;
    }
    const { error } = await db.from("staff_roles").upsert({ user_id: body.id, role: body.role }, { onConflict: "user_id" });
    if (error) throw error;
    await db.from("activity_logs").insert({ actor_id: user.id, entity_type: "staff_role", entity_id: body.id, action: "staff_role_changed", details: { previousRole: current?.role ?? null, role: body.role, providerCode: body.role === "provider_staff" ? providerCode : null } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Staff role update failed";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Staff role could not be updated." }, { status });
  }
}
