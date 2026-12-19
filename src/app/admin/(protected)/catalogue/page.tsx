import { AdminCatalogueManager } from "@/components/admin-catalogue-manager";
import { redirectShopStaffToRequests } from "@/lib/admin/page-access";
export const dynamic = "force-dynamic";
export default async function AdminCataloguePage() { await redirectShopStaffToRequests(); return <main className="admin-page"><AdminCatalogueManager /></main>; }
