/**
 * Old Document Centre link (/hub/hrms/documents?tab=…): the Document Centre is now three pages under HRMS
 * (Company Documents, Employee Documents, My Documents, in documents/); this sends old links and notifications on.
 */
import { Navigate, useSearchParams } from "react-router-dom";
import { DOC_PAGES } from "./documents/types";

export default function DocumentsRedirect() {
  const [params] = useSearchParams();
  const tab = params.get("tab");
  const to = tab === "company" ? DOC_PAGES.company.href : tab === "employee" ? DOC_PAGES.employee.href : DOC_PAGES.mine.href;
  return <Navigate to={to} replace />;
}
