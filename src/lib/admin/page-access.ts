import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";

export async function redirectShopStaffToRequests() {
  const { role } = await requireStaff([
    "admin", "super_admin", "sales_admin", "repair_admin", "catalogue_manager", "inventory_manager", "location_manager", "support_agent", "inspector", "provider_staff",
  ]);
  if (role === "provider_staff") redirect("/admin/requests");
}
