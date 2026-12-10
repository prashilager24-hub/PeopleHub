import { Outlet, useLocation } from "react-router-dom";
import { RoleProvider } from "@/peoplehub/lib/role";
import AccessDenied from "@/components/layout/AccessDenied";
import { hasModuleAccess, isAdminUser } from "@/lib/permissions";
import { findNav, hubPageAccess } from "@/peoplehub/nav";

/** Frame for every People Hub page: checks the page's Access Management permission, then shows the page */
export default function HubShell() {
  const { pathname } = useLocation();
  const path = pathname.replace(/\/+$/, "").toLowerCase();
  // Each page is an Access Management module; a page not in the menu (old sample pages) is for Admins only
  const page = findNav(path);
  const isLdPage = path.startsWith("/hub/ld");
  const allowed = isLdPage || (page ? hasModuleAccess(hubPageAccess(page.href)) : isAdminUser());
  if (!allowed) return <AccessDenied module={page ? hubPageAccess(page.href) : undefined} />;
  return (
    <RoleProvider>
      <div className="space-y-6">
        <Outlet />
      </div>
    </RoleProvider>
  );
}
