
// export default App;
import { Navigate, Route, Routes } from "react-router-dom";
import ProtectedRoute from "@/components/layout/ProtectedRoute"
import IndexPage from "@/pages/login";
import DashboardHome from "@/pages/home";
import ActivityLogPage from "@/pages/activityLog";
import DepartmentsPage from "@/pages/departments";
import TaskManagementPage from "@/pages/taskManagement";
import ReportsPage from "@/pages/reports";
import History from "@/pages/history";
import AccessManagementPage from "@/pages/accessManagement";
import ProfilePage from "@/pages/profile";
import UserLocationsPage from "@/pages/userLocations";
import MasterLogPage from "@/pages/masterLog";
import NotificationsPage from "@/pages/notifications";
import { PmsIndex, PmsDashboardPage, PmsFeedbackPage, PmsQuarterlyPage, PmsMyQuarterPage, PmsReportPage } from "@/pages/pmsPages";
import { MyAppraisalPage, AppraisalDepartmentsPage, DepartmentDetailPage, SplitPage, AllocationPage, RequestsPage, PersonPage, HrPostponementsPage, AppraisalSetupPage } from "@/pages/appraisalPages";
import Efficiency from "./pages/efficiency";
import PerformanceReport from "./pages/performanceReport";
import ResetPasswordPage from "./pages/forgotPassword";
import TargetManagement from "./pages/targetManagement";
import DailyLogs from "./pages/dailyLogs";
import Layout from "./components/layout/Layout";
import { Outlet } from "react-router-dom";
import Logout from "./pages/logout";
import EntryApproval from "./pages/entryApproval";
import FormPage from "./pages/forms";

import GoalManagement from "./pages/goalManagement";
import Goals from "./pages/goals";
import QueryReport from "./pages/queryReport";
import HRFeedback from "./pages/hrFeedback";
import { peopleHubRoutes } from "@/peoplehub/routes";

const ProtectedLayout = () => (
  <ProtectedRoute>
    <Layout>
      <Outlet />
    </Layout>
  </ProtectedRoute>
);

function App() {
  return (
    <Routes>

      {/* Public Route */}
      <Route
        path="/"
        element={<IndexPage />}
      />

      {/* PROTECTED ROUTES WITH CONSTANT SIDEBAR + TOPBAR */}
      <Route element={<ProtectedLayout />}>
        <Route path="/dashboard" element={<ProtectedRoute module="dashboard"><DashboardHome /></ProtectedRoute>} />
        <Route path="/activity-log" element={<ActivityLogPage />} />
        <Route path="/departments" element={<ProtectedRoute module="deptmgmt"><DepartmentsPage /></ProtectedRoute>} />
        <Route path="/departments/sub/:subId" element={<ProtectedRoute module="deptmgmt"><DepartmentsPage /></ProtectedRoute>} />
        <Route path="/departments/:id" element={<ProtectedRoute module="deptmgmt"><DepartmentsPage /></ProtectedRoute>} />
        <Route path="/department" element={<Navigate to="/departments" replace />} />
        <Route path="/primaryDepartment" element={<Navigate to="/departments" replace />} />
        <Route path="/daily-activity" element={<ProtectedRoute module="dataentry"><FormPage /></ProtectedRoute>} />
        <Route path="/department-forms" element={<Navigate to="/daily-activity" replace />} />
        <Route path="/tasks" element={<ProtectedRoute module="taskmgmt"><TaskManagementPage /></ProtectedRoute>} />
        <Route path="/target" element={<ProtectedRoute module="targetmgmt"><TargetManagement /></ProtectedRoute>} />
        <Route path="/daily-log" element={<ProtectedRoute module="mydata"><DailyLogs /></ProtectedRoute>} />
        <Route path="/notifications" element={<ProtectedRoute module="notifications"><NotificationsPage /></ProtectedRoute>} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/:userId" element={<ProfilePage />} />
        <Route path="/access-management" element={<ProtectedRoute module="accessmgmt"><AccessManagementPage /></ProtectedRoute>} />
        <Route path="/user-locations" element={<ProtectedRoute module="userLocations"><UserLocationsPage /></ProtectedRoute>} />
        <Route path="/master-log" element={<ProtectedRoute module="masterLog"><MasterLogPage /></ProtectedRoute>} />
        <Route path="/efficiency-report" element={<ProtectedRoute module="perf"><Efficiency /></ProtectedRoute>} />
        <Route path="/dashboard/performance-report" element={<ProtectedRoute module="perf_report"><PerformanceReport /></ProtectedRoute>} />
        <Route path="/Goal-management" element={<ProtectedRoute module="goalmgmt"><GoalManagement /></ProtectedRoute>} />
        <Route path="/pms" element={<ProtectedRoute module="pms"><PmsIndex /></ProtectedRoute>} />
        <Route path="/pms/dashboard" element={<ProtectedRoute module="pms_dashboard"><PmsDashboardPage /></ProtectedRoute>} />
        <Route path="/manager-feedback" element={<ProtectedRoute module="pms_feedback"><PmsFeedbackPage /></ProtectedRoute>} />
        <Route path="/pms/manager-feedback" element={<Navigate to="/manager-feedback" replace />} />
        <Route path="/pms/quarterly-review" element={<ProtectedRoute module="pms_quarterly"><PmsQuarterlyPage /></ProtectedRoute>} />
        <Route path="/pms/my-quarter" element={<ProtectedRoute module="pms_my_quarter"><PmsMyQuarterPage /></ProtectedRoute>} />
        <Route path="/pms/report" element={<ProtectedRoute module="pms_report"><PmsReportPage /></ProtectedRoute>} />
        <Route path="/appraisal" element={<ProtectedRoute module="appr_my"><MyAppraisalPage /></ProtectedRoute>} />
        <Route path="/appraisal/departments" element={<ProtectedRoute module="appr_departments"><AppraisalDepartmentsPage /></ProtectedRoute>} />
        <Route path="/appraisal/departments/:departmentId/:period" element={<ProtectedRoute module="appraisal"><DepartmentDetailPage /></ProtectedRoute>} />
        <Route path="/appraisal/overview" element={<Navigate to="/appraisal/departments" replace />} />
        <Route path="/appraisal/split" element={<ProtectedRoute module="appr_split"><SplitPage /></ProtectedRoute>} />
        <Route path="/appraisal/allocation" element={<ProtectedRoute module="appr_allocation"><AllocationPage /></ProtectedRoute>} />
        <Route path="/appraisal/requests" element={<ProtectedRoute module="appr_requests"><RequestsPage /></ProtectedRoute>} />
        <Route path="/appraisal/person/:cycleId" element={<ProtectedRoute module="appraisal"><PersonPage /></ProtectedRoute>} />
        <Route path="/appraisal/hr" element={<ProtectedRoute module="appr_hr"><HrPostponementsPage /></ProtectedRoute>} />
        <Route path="/appraisal/setup" element={<ProtectedRoute module="appr_setup"><AppraisalSetupPage /></ProtectedRoute>} />
        <Route path="/Entry-Approval" element={<ProtectedRoute module="entryApproval"><EntryApproval /></ProtectedRoute>} />
        <Route path="/User-History" element={<ProtectedRoute module="userHistory"><History /></ProtectedRoute>} />
        <Route path="/Query-Report" element={<ProtectedRoute module="queryReport"><QueryReport /></ProtectedRoute>} />



        <Route path="/goals" element={<ProtectedRoute module="goals"><Goals /></ProtectedRoute>} />
        <Route path="/support/:section" element={<ProtectedRoute><HRFeedback /></ProtectedRoute>} />
        <Route path="/support" element={<Navigate to="/support/query" replace />} />
        <Route path="/hr-feedback" element={<Navigate to="/support/query" replace />} />
        {/* People Hub modules (sample data for now): /hub/... */}
        {peopleHubRoutes}



      </Route>

      {/* Public */}
      <Route path="/logout" element={<Logout />} />
      <Route path="/passwordHandler" element={<ResetPasswordPage />} />

    </Routes>
  );
}


export default App;
