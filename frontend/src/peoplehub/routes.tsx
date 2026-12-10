import { Navigate, Route } from "react-router-dom";
import { homePath } from "@/lib/permissions";
import MySpace from "@/peoplehub/views/home/MySpace";
import HubShell from "@/peoplehub/HubShell";
import { ModulePage } from "@/peoplehub/ModulePage";
import { MODULES, type ModuleId } from "@/peoplehub/modules/registry";
import HrmsDashboard from "@/peoplehub/views/hrms/Dashboard";
import HrmsReports from "@/peoplehub/views/hrms/Reports";
import Leave from "@/peoplehub/views/hrms/Leave";
import Attendance from "@/peoplehub/views/hrms/Attendance";
import Probation from "@/peoplehub/views/hrms/Probation";
import Exit from "@/peoplehub/views/hrms/Exit";
import Onboarding from "@/peoplehub/views/hrms/Onboarding";
import DocumentsRedirect from "@/peoplehub/views/hrms/Documents";
import CompanyDocs from "@/peoplehub/views/hrms/documents/CompanyDocs";
import EmployeeDocs from "@/peoplehub/views/hrms/documents/EmployeeDocs";
import MyDocs from "@/peoplehub/views/hrms/documents/MyDocs";
import TeamChange from "@/peoplehub/views/hrms/TeamChange";
import OrgChart from "@/peoplehub/views/hrms/OrgChart";
import { IdCard } from "@/peoplehub/views/assets/IdCard";
import { InterviewStages } from "@/peoplehub/views/talent/InterviewStages";
import { OfferLetter } from "@/peoplehub/views/talent/OfferLetter";
import { PmsDashboard, TargetGoals } from "@/peoplehub/views/pms/TargetGoals";
import { EpaReview } from "@/peoplehub/views/pms/EpaReview";
import { WeightagePage } from "@/peoplehub/views/pms/Weightage";
import { DailyTasks } from "@/peoplehub/views/pms/DailyTasks";
import { Worklog } from "@/peoplehub/views/pms/Worklog";
import { FinanceVariablePay, MyVariablePay, TeamVariablePay, VariablePayEligibility } from "@/peoplehub/views/variablePay/VariablePay";
import { AllIdeas, MyIdeas } from "@/peoplehub/views/ideabox";
import { OpenRoles } from "@/peoplehub/views/talent/OpenRoles";
import { InterviewTracker } from "@/peoplehub/views/talent/InterviewTracker";
import { UploadApplicants } from "@/peoplehub/views/talent/UploadApplicants";
import { ApplicantsDatabase } from "@/peoplehub/views/talent/ApplicantsDatabase";
import { TrainingModules } from "@/peoplehub/views/ld/TrainingModules";
import { ModuleDetail } from "@/peoplehub/views/ld/ModuleDetail";
import { TraineeList } from "@/peoplehub/views/ld/TraineeList";
import { EmployeeFeedback } from "@/peoplehub/views/ld/EmployeeFeedback";
import { CandidateFeedback } from "@/peoplehub/views/ld/CandidateFeedback";
import { ConfirmationReport } from "@/peoplehub/views/ld/ConfirmationReport";
import { LdSettings } from "@/peoplehub/views/ld/LdSettings";

/** Hand-built People Hub screens; every other /hub page is drawn from its config in modules/registry (sample data) */
const CUSTOM: Record<string, React.ReactNode> = {
  home: <MySpace />, // the landing page of everyone: own details, leave, calendar (server /hrms/home)
  "dashboard/hrms": <HrmsDashboard />, // real data (HRMS)
  "dashboard/pms": <PmsDashboard />, // real data (same figures as Target & Goals)
  "taskly/goals": <TargetGoals />, // real data: targets and goals from Taskly
  "taskly/weightage": <WeightagePage />, // real data: Goal / Target weightage per person and quarter (server /target-goals/weightage)
  "taskly/epa-review": <EpaReview />, // real data: quarter-wise EPA (server /epa)
  "taskly/daily-tasks": <DailyTasks />, // real data: the task entry of Daily Activity (server /daily-tasks)
  "taskly/worklog": <Worklog />,
  // Variable Pay: real data, the appraisal way (send → A1 → A2 → Finance Head → paid)
  "variable-pay/my": <MyVariablePay />,
  "variable-pay/team": <TeamVariablePay />,
  "variable-pay/finance": <FinanceVariablePay />,
  "variable-pay/eligibility": <VariablePayEligibility />,
  // HRMS: real data (server /hrms)
  "hrms/onboarding": <Onboarding />,
  "hrms/probation": <Probation />,
  "hrms/exit": <Exit />,
  "hrms/leave": <Leave />,
  "hrms/attendance": <Attendance />,
  "hrms/team-change": <TeamChange />,
  // Document Centre: three pages, each its own Access Management id (views/hrms/documents)
  "hrms/documents/company": <CompanyDocs />,
  "hrms/documents/employee": <EmployeeDocs />,
  "hrms/documents/mine": <MyDocs />,
  "hrms/org-chart": <OrgChart />,
  "hrms/reports": <HrmsReports />,
  "talent/interview-stages": <InterviewStages />,
  "talent/offer-letter": <OfferLetter />,
  "talent/open-roles": <OpenRoles />,
  "talent/interview-tracker": <InterviewTracker />,
  "talent/upload-applicants": <UploadApplicants />,
  "talent/employee-database": <ApplicantsDatabase />,
  "assets/id-card": <IdCard />,
  "ld/training": <TrainingModules />,
  "ld/trainees": <TraineeList />,
  "ld/feedback": <EmployeeFeedback />,
  "ld/candidate-feedback": <CandidateFeedback />,
  "ld/confirmation": <ConfirmationReport />,
  "ld/settings": <LdSettings />,
  // Idea Box: real data (server /ideabox); its code lives in views/ideabox only
  "ideabox/my": <MyIdeas />,
  "ideabox/all": <AllIdeas />,
};

/** Worked out when opened, so it follows the person signed in now */
const GoHome = () => <Navigate to={homePath()} replace />;

/** The People Hub routes, placed inside the signed-in layout: /hub/<module>/<page> */
export const peopleHubRoutes = (
  <>
  {/* the old single Ideabox page link opens My Ideas */}
  <Route path="/hub/ideabox" element={<Navigate to="/hub/ideabox/my" replace />} />
  {/* the old one-page Document Centre link (and ?tab=… from older notifications) opens the matching page */}
  <Route path="/hub/hrms/documents" element={<DocumentsRedirect />} />
  <Route path="/hub" element={<HubShell />}>
    <Route index element={<GoHome />} />
    <Route path="ld/training/:id" element={<ModuleDetail />} />
    {Object.entries(CUSTOM).map(([path, el]) => <Route key={path} path={path} element={el} />)}
    {(Object.keys(MODULES) as ModuleId[]).filter((id) => !(String(id) in CUSTOM)).map((id) => <Route key={String(id)} path={String(id)} element={<ModulePage key={String(id)} id={id} />} />)}
    <Route path="*" element={<GoHome />} />
  </Route>
  </>
);
