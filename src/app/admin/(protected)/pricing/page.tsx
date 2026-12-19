import { AdminPricingReview } from "@/components/admin-pricing-review";
import { AdminPricingCustomize } from "@/components/admin-pricing-customize";
import { requireStaff } from "@/lib/auth/staff";
export const dynamic = "force-dynamic";
export default async function AdminPricingPage() { const { role } = await requireStaff(["admin", "super_admin", "repair_admin", "provider_staff"]); return <main className="admin-page"><AdminPricingReview />{role !== "provider_staff" && <AdminPricingCustomize />}</main>; }
