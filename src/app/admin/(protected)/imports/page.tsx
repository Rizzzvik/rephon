import { redirect } from "next/navigation";
import { AdminImportConsole } from "@/components/admin-import-console";
import { requireStaff } from "@/lib/auth/staff";

export const dynamic = "force-dynamic";

export default async function AdminImportsPage() {
  try { const { role } = await requireStaff(["admin", "super_admin", "repair_admin", "catalogue_manager", "provider_staff"]); if (role === "provider_staff") redirect("/admin/requests"); await requireStaff(["admin", "super_admin", "repair_admin", "catalogue_manager"], "imports.manage"); }
  catch { redirect("/admin/login?next=%2Fadmin%2Fimports"); }
  return <AdminImportConsole />;
}
