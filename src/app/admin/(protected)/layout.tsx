import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getStaffProviderCodes, requireStaff } from "@/lib/auth/staff";

export const dynamic = "force-dynamic";

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  try {
    const { user, role } = await requireStaff(["admin","super_admin","sales_admin","repair_admin","catalogue_manager","inventory_manager","location_manager","support_agent","inspector","provider_staff"]);
    if (role === "provider_staff" && (await getStaffProviderCodes(user.id)).length === 0) throw new Error("Shop access could not be verified");
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "";
    const access = message.includes("not authorised") ? "role"
      : message === "Authentication required" ? "session"
      : message.includes("could not be verified") ? "verify"
      : "configuration";
    redirect(`/admin/login?next=%2Fadmin&access=${access}`);
  }
  return <>{children}</>;
}
