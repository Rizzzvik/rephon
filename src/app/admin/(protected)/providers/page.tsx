import { AdminLocationManager } from "@/components/admin-location-manager";
import { redirectShopStaffToRequests } from "@/lib/admin/page-access";
export const dynamic = "force-dynamic";
export default async function AdminProvidersPage() { await redirectShopStaffToRequests(); return <main className="admin-page"><AdminLocationManager kind="providers" /></main>; }
