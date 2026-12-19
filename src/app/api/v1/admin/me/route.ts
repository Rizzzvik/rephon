import { NextResponse } from "next/server";
import { getStaffProviderCodes, requireStaff } from "@/lib/auth/staff";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { user, role } = await requireStaff([
      "admin", "super_admin", "sales_admin", "repair_admin", "catalogue_manager", "inventory_manager", "location_manager", "support_agent", "inspector", "provider_staff",
    ]);
    const providerCodes = role === "provider_staff" ? await getStaffProviderCodes(user.id) : [];
    if (role === "provider_staff" && providerCodes.length === 0) {
      return NextResponse.json({ error: "No active shop has been assigned to this staff account." }, { status: 403 });
    }
    return NextResponse.json({ role, providerCodes });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Staff access unavailable";
    const status = message === "Authentication required" ? 401 : message.includes("authorised") || message.includes("shop access") ? 403 : 503;
    return NextResponse.json({ error: status === 401 || status === 403 ? message : "Staff access is temporarily unavailable." }, { status });
  }
}
