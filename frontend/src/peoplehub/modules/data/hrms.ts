import { CalendarDays, Clock, FileCheck2, FileText, HandCoins, Plus, Receipt, Send, ShieldCheck, UserCheck, UserMinus, UserPlus, Users, Wallet, ArrowLeftRight, Upload } from "lucide-react"
import { cycle, DEPARTMENTS, pick, PEOPLE } from "@/peoplehub/mocks/people"
import type { ModuleConfig } from "@/peoplehub/modules/types"

const days = ["03 Nov 2026", "07 Nov 2026", "10 Nov 2026", "12 Nov 2026", "14 Nov 2026", "17 Nov 2026", "19 Nov 2026", "21 Nov 2026", "24 Nov 2026"]

export const hrms: Record<string, ModuleConfig> = {
  "hrms/onboarding": {
    eyebrow: "HRMS",
    title: "Onboarding",
    description: "Track new joiners from offer acceptance to their first week: documents, assets, accounts and induction.",
    stats: [
      { label: "Joining this month", value: "14", delta: "+4", trend: "up", hint: "vs last month", icon: UserPlus },
      { label: "Docs pending", value: "6", hint: "across 4 joiners", icon: FileText },
      { label: "Assets to issue", value: "9", hint: "laptops & ID cards", icon: ShieldCheck },
      { label: "Avg. time to productive", value: "11 days", delta: "-2d", trend: "down", upIsGood: false, icon: Clock },
    ],
    actions: [
      { label: "Import joiners", icon: Upload, toast: "Joiner list imported" },
      {
        label: "Add new joiner",
        icon: Plus,
        form: {
          title: "Add new joiner",
          description: "Creates the onboarding checklist and notifies IT, Admin and the reporting manager.",
          submitLabel: "Start onboarding",
          status: "In Progress",
          success: "Onboarding started",
          fields: [
            { name: "employee", label: "Full name", type: "text", required: true, placeholder: "e.g. Rahul Jain" },
            { name: "email", label: "Personal email", type: "email", required: true },
            { name: "department", label: "Department", type: "select", options: DEPARTMENTS, required: true },
            { name: "designation", label: "Designation", type: "text", required: true },
            { name: "doj", label: "Date of joining", type: "date", required: true },
            { name: "buddy", label: "Onboarding buddy", type: "person" },
          ],
        },
      },
    ],
    table: {
      title: "Joiners pipeline",
      description: "Click a joiner to see the full checklist status.",
      tabsOn: "status",
      filters: [{ key: "department", label: "Departments" }],
      columns: [
        { key: "employee", label: "Joiner", type: "person" },
        { key: "department", label: "Department", minor: true },
        { key: "doj", label: "Joining date", type: "date" },
        { key: "progress", label: "Checklist", type: "progress" },
        { key: "buddy", label: "Buddy", minor: true },
        { key: "status", label: "Status", type: "status" },
      ],
      details: [
        { key: "docs", label: "Documents" },
        { key: "assets", label: "Assets" },
        { key: "accounts", label: "Accounts (Email, Slack, HRMS)" },
      ],
      rows: PEOPLE.slice(-8).map((p, i) => ({
        id: `ONB-${2401 + i}`,
        employee: p,
        department: p.department,
        doj: cycle(["01 Dec 2026", "25 Nov 2026", "08 Dec 2026", "18 Nov 2026"], i),
        progress: cycle([100, 80, 45, 20, 65, 100, 30, 90], i),
        buddy: cycle(["Aarav Sharma", "Kavya Krishnan", "Meera Joshi", "Rahul Verma"], i),
        status: cycle(["Completed", "In Progress", "In Progress", "Pending", "In Progress", "Completed", "Pending", "In Progress"], i),
        docs: cycle(["All verified", "PAN pending", "Aadhaar & PAN pending", "Not started"], i),
        assets: cycle(["Laptop issued", "Laptop allocated", "Requested", "Not started"], i),
        accounts: cycle(["Created", "Created", "Pending IT", "Pending IT"], i),
      })),
    },
  },

  "hrms/probation": {
    eyebrow: "HRMS",
    title: "Probation",
    description: "Review employees completing probation and record a confirmation or an extension.",
    employee: { title: "My Probation", description: "Your probation timeline and review status.", scope: "self" },
    approvals: true,
    stats: [
      { label: "Due in 30 days", value: "8", icon: CalendarDays },
      { label: "Pending manager review", value: "5", icon: Clock },
      { label: "Confirmed (YTD)", value: "42", delta: "+12%", trend: "up", icon: UserCheck },
      { label: "Extended (YTD)", value: "3", hint: "6.7% of reviews", icon: ArrowLeftRight },
    ],
    actions: [{ label: "Send reminders", icon: Send, role: "admin", toast: "Reminders sent to 5 reporting managers" }],
    table: {
      title: "Probation reviews",
      tabsOn: "status",
      filters: [{ key: "department", label: "Departments" }],
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "department", label: "Department", minor: true },
        { key: "joined", label: "Joined", type: "date", minor: true },
        { key: "ends", label: "Probation ends", type: "date" },
        { key: "manager", label: "Reviewer", minor: true },
        { key: "rating", label: "Rating", type: "rating" },
        { key: "status", label: "Status", type: "status" },
      ],
      details: [{ key: "recommendation", label: "Manager recommendation" }],
      rows: pick(9, 6).map((p, i) => ({
        id: `PRB-${310 + i}`,
        employee: p,
        department: p.department,
        joined: p.joined,
        ends: cycle(["12 Dec 2026", "28 Nov 2026", "05 Dec 2026", "20 Dec 2026", "02 Dec 2026"], i),
        manager: p.manager,
        rating: cycle([4.2, 3.8, 4.5, 3.1, 4.0, 2.8, 4.6, 3.5, 3.9], i),
        status: cycle(["Pending", "Confirmed", "Pending", "Extension", "Under Review", "Extension", "Confirmed", "Pending", "Confirmed"], i),
        recommendation: cycle(["Confirm", "Confirm", "Confirm", "Extend by 3 months", "Confirm"], i),
      })),
    },
  },

  "hrms/exit": {
    eyebrow: "HRMS",
    title: "Exit & Full and Final (F&F)",
    description: "Manage resignations, notice periods, clearances and the final settlement in one place.",
    employee: { title: "My Exit Request", description: "Submit a resignation and track your clearance and F&F.", scope: "self" },
    approvals: true,
    stats: [
      { label: "Active exits", value: "7", icon: UserMinus },
      { label: "In notice period", value: "5", icon: Clock },
      { label: "F&F pending", value: "3", hint: "₹4.8L to settle", icon: Wallet },
      { label: "Attrition (annualised)", value: "11.2%", delta: "-1.4%", trend: "down", upIsGood: false, icon: Users },
    ],
    actions: [
      {
        label: "Submit resignation",
        icon: Send,
        role: "employee",
        form: {
          title: "Submit resignation",
          description: "Your reporting manager and HR will be notified.",
          submitLabel: "Submit",
          success: "Resignation submitted",
          fields: [
            { name: "lwd", label: "Proposed last working day", type: "date", required: true },
            { name: "reason", label: "Primary reason", type: "select", options: ["Career growth", "Higher studies", "Relocation", "Compensation", "Personal", "Other"], required: true },
            { name: "notes", label: "Comments", type: "textarea", placeholder: "Anything you would like to share (optional)" },
          ],
        },
      },
      {
        label: "Initiate exit",
        icon: Plus,
        role: "admin",
        form: {
          title: "Initiate exit",
          submitLabel: "Initiate",
          success: "Exit initiated and clearance checklist created",
          fields: [
            { name: "employee", label: "Employee", type: "person", required: true },
            { name: "type", label: "Exit type", type: "select", options: ["Resignation", "Termination", "Retirement", "Contract end"], required: true },
            { name: "lwd", label: "Last working day", type: "date", required: true },
            { name: "reason", label: "Reason", type: "textarea" },
          ],
        },
      },
    ],
    table: {
      title: "Exit tracker",
      tabsOn: "status",
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "type", label: "Type", minor: true },
        { key: "lwd", label: "Last working day", type: "date" },
        { key: "clearance", label: "Clearance", type: "progress" },
        { key: "fnf", label: "F&F amount", type: "currency", minor: true, align: "right" },
        { key: "status", label: "Status", type: "status" },
      ],
      details: [
        { key: "reason", label: "Reason" },
        { key: "pending", label: "Pending clearances" },
      ],
      rows: pick(7, 9).map((p, i) => ({
        id: `EXT-${120 + i}`,
        employee: p,
        type: cycle(["Resignation", "Resignation", "Contract end", "Resignation", "Termination"], i),
        lwd: cycle(["15 Dec 2026", "30 Nov 2026", "10 Jan 2027", "05 Dec 2026", "28 Nov 2026"], i),
        clearance: cycle([20, 100, 60, 40, 100, 80, 0], i),
        fnf: cycle([142000, 98000, 186000, 74000, 121000, 88000, 0], i),
        status: cycle(["Notice Period", "Completed", "Notice Period", "Pending", "Completed", "Processing", "Submitted"], i),
        reason: cycle(["Career growth", "Relocation", "Higher studies", "Compensation", "Personal"], i),
        pending: cycle(["IT, Finance", "None", "Admin", "IT, Admin, Finance", "None", "Finance", "All"], i),
      })),
    },
  },

  "hrms/leave-attendance": {
    eyebrow: "HRMS",
    title: "Leave & Attendance",
    description: "Leave requests, balances and daily attendance across the organisation.",
    employee: {
      title: "My Leave & Attendance",
      description: "Apply for leave, track approvals and view your attendance.",
      scope: "self",
      stats: [
        { label: "Casual leave", value: "6 / 12", hint: "days available", icon: CalendarDays },
        { label: "Sick leave", value: "5 / 8", hint: "days available", icon: CalendarDays },
        { label: "Earned leave", value: "14.5", hint: "days available", icon: CalendarDays },
        { label: "Attendance (Nov)", value: "96%", delta: "+2%", trend: "up", icon: Clock },
      ],
    },
    approvals: true,
    stats: [
      { label: "Present today", value: "212 / 236", hint: "89.8%", icon: UserCheck },
      { label: "On leave today", value: "14", icon: CalendarDays },
      { label: "Pending approvals", value: "9", icon: Clock },
      { label: "Avg. working hours", value: "8h 42m", delta: "+12m", trend: "up", icon: Clock },
    ],
    actions: [
      {
        label: "Apply leave",
        icon: Plus,
        form: {
          title: "Apply for leave",
          description: "Your reporting manager will receive the request for approval.",
          submitLabel: "Submit request",
          success: "Leave request submitted",
          fields: [
            { name: "type", label: "Leave type", type: "select", options: ["Casual", "Sick", "Earned", "Comp-off", "Work from home"], required: true },
            { name: "days", label: "Number of days", type: "number", required: true },
            { name: "from", label: "From", type: "date", required: true },
            { name: "to", label: "To", type: "date", required: true },
            { name: "reason", label: "Reason", type: "textarea", required: true },
          ],
        },
      },
    ],
    table: {
      title: "Leave requests",
      tabsOn: "status",
      filters: [{ key: "type", label: "Leave types" }],
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "type", label: "Type" },
        { key: "from", label: "From", type: "date", minor: true },
        { key: "to", label: "To", type: "date", minor: true },
        { key: "days", label: "Days", type: "number" },
        { key: "status", label: "Status", type: "status" },
      ],
      details: [{ key: "reason", label: "Reason" }],
      rows: [...pick(12, 2), ...pick(3, 5)].map((p, i) => ({
        id: `LV-${5520 + i}`,
        employee: p,
        type: cycle(["Casual", "Sick", "Earned", "Work from home", "Comp-off"], i),
        from: cycle(days, i),
        to: cycle(days, i + 1),
        days: cycle([1, 2, 3, 1, 0.5, 5], i),
        status: cycle(["Pending", "Approved", "Approved", "Rejected", "Pending", "Approved", "Pending"], i),
        reason: cycle(["Family function", "Fever", "Vacation", "Personal work", "Doctor appointment"], i),
      })),
    },
  },

  "hrms/internal-movements": {
    eyebrow: "HRMS",
    title: "Internal Movements",
    description: "Transfers, promotions and team changes, with approvals from both the current and the new manager.",
    employee: { title: "My Internal Movements", description: "Apply for internal roles and track your transfer requests.", scope: "self" },
    approvals: true,
    stats: [
      { label: "Open requests", value: "6", icon: ArrowLeftRight },
      { label: "Promotions (YTD)", value: "28", delta: "+9", trend: "up", icon: UserCheck },
      { label: "Transfers (YTD)", value: "15", icon: ArrowLeftRight },
      { label: "Internal fill rate", value: "34%", delta: "+6%", trend: "up", hint: "of open roles", icon: Users },
    ],
    actions: [
      {
        label: "Raise movement",
        icon: Plus,
        form: {
          title: "Raise internal movement",
          submitLabel: "Submit for approval",
          success: "Movement request raised",
          fields: [
            { name: "employee", label: "Employee", type: "person", required: true },
            { name: "type", label: "Movement type", type: "select", options: ["Promotion", "Transfer", "Team change", "Location change"], required: true },
            { name: "from", label: "From", type: "text", placeholder: "Current team / role" },
            { name: "to", label: "To", type: "text", required: true, placeholder: "New team / role" },
            { name: "effective", label: "Effective date", type: "date", required: true },
          ],
        },
      },
    ],
    table: {
      title: "Movement requests",
      tabsOn: "status",
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "type", label: "Type" },
        { key: "from", label: "From", minor: true },
        { key: "to", label: "To" },
        { key: "effective", label: "Effective", type: "date", minor: true },
        { key: "status", label: "Status", type: "status" },
      ],
      rows: pick(8, 3).map((p, i) => ({
        id: `MOV-${880 + i}`,
        employee: p,
        type: cycle(["Promotion", "Transfer", "Team change", "Location change"], i),
        from: `${p.department} · ${p.location}`,
        to: cycle(["Engineering · Platform", "Pune office", "Product Design", "Senior role", "Bengaluru office"], i),
        effective: cycle(["01 Dec 2026", "01 Jan 2027", "15 Dec 2026"], i),
        status: cycle(["Pending", "Approved", "Under Review", "Approved", "Rejected", "Pending", "Approved", "Pending"], i),
      })),
    },
  },

  "hrms/payroll": {
    eyebrow: "HRMS",
    title: "Payroll Inputs",
    description: "Prepare monthly payroll inputs: attendance, loss of pay, overtime, arrears and one-time payments. Then hand off to Finance.",
    stats: [
      { label: "Payroll month", value: "Nov 2026", hint: "cut-off 25 Nov", icon: CalendarDays },
      { label: "Employees in run", value: "236", icon: Users },
      { label: "LOP days", value: "18.5", hint: "across 9 employees", icon: Clock },
      { label: "Gross payout", value: "₹2.14Cr", delta: "+3.1%", trend: "up", icon: Wallet },
    ],
    actions: [
      { label: "Lock attendance", icon: ShieldCheck, toast: "Attendance locked for Nov 2026" },
      { label: "Send to Finance", icon: Send, toast: "Payroll inputs sent to Finance for processing" },
    ],
    table: {
      title: "Employee payroll inputs: Nov 2026",
      filters: [{ key: "department", label: "Departments" }],
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "department", label: "Department", minor: true },
        { key: "paydays", label: "Paid days", type: "number" },
        { key: "lop", label: "LOP", type: "number" },
        { key: "ot", label: "OT hrs", type: "number", minor: true },
        { key: "gross", label: "Gross", type: "currency", align: "right" },
        { key: "status", label: "Status", type: "status" },
      ],
      rows: PEOPLE.map((p, i) => ({
        id: `PAY-${p.id}`,
        employee: p,
        department: p.department,
        paydays: cycle([30, 30, 28.5, 30, 29, 30], i),
        lop: cycle([0, 0, 1.5, 0, 1, 0], i),
        ot: cycle([0, 6, 0, 12, 0, 4], i),
        gross: 60000 + ((i * 7919) % 140000),
        status: cycle(["Verified", "Verified", "Pending", "Verified", "In Review"], i),
      })),
    },
  },

  "hrms/salary-slips": {
    eyebrow: "HRMS",
    title: "Salary Slips",
    description: "Monthly salary slips for all employees. Download, re-send or view the breakdown.",
    employee: { title: "My Salary Slips", description: "Download your monthly payslips and view the earnings breakdown.", scope: "self" },
    stats: [
      { label: "Slips generated (Oct)", value: "236 / 236", icon: FileCheck2 },
      { label: "Emailed", value: "236", icon: Send },
      { label: "Viewed", value: "188", hint: "79.6%", icon: FileText },
      { label: "Queries raised", value: "4", icon: Receipt },
    ],
    actions: [{ label: "Download all (ZIP)", icon: FileText, role: "admin", toast: "Preparing ZIP of 236 payslips" }],
    table: {
      title: "Payslips",
      filters: [{ key: "month", label: "Months" }],
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "month", label: "Month" },
        { key: "gross", label: "Gross", type: "currency", align: "right", minor: true },
        { key: "deductions", label: "Deductions", type: "currency", align: "right", minor: true },
        { key: "net", label: "Net pay", type: "currency", align: "right" },
        { key: "status", label: "Status", type: "status" },
      ],
      details: [
        { key: "basic", label: "Basic", type: "currency" },
        { key: "hra", label: "HRA", type: "currency" },
        { key: "special", label: "Special allowance", type: "currency" },
        { key: "pf", label: "Provident Fund", type: "currency" },
        { key: "tds", label: "TDS", type: "currency" },
      ],
      rows: [...["Oct 2026", "Sep 2026", "Aug 2026", "Jul 2026", "Jun 2026", "May 2026"].map((m, i) => ({ m, p: PEOPLE[0], i })), ...PEOPLE.slice(1, 12).map((p, i) => ({ m: "Oct 2026", p, i: i + 6 }))].map(({ m, p, i }) => {
        const gross = p.id === PEOPLE[0].id ? 185000 : 70000 + ((i * 6151) % 120000)
        const pf = Math.round(gross * 0.4 * 0.12), tds = Math.round(gross * 0.09)
        return {
          id: `SLP-${p.id}-${m.replace(" ", "")}`,
          employee: p,
          month: m,
          gross,
          deductions: pf + tds + 200,
          net: gross - pf - tds - 200,
          status: "Paid",
          basic: Math.round(gross * 0.4),
          hra: Math.round(gross * 0.2),
          special: Math.round(gross * 0.4),
          pf,
          tds,
        }
      }),
    },
  },

  "hrms/loans": {
    eyebrow: "HRMS",
    title: "Loans & Salary Advance",
    description: "Request salary advances or employee loans and track EMI recovery through payroll.",
    employee: { title: "My Loans & Advances", description: "Request an advance or loan and track your EMIs.", scope: "self" },
    approvals: true,
    stats: [
      { label: "Active loans", value: "18", icon: HandCoins },
      { label: "Outstanding", value: "₹23.6L", icon: Wallet },
      { label: "Pending requests", value: "4", icon: Clock },
      { label: "Recovered this month", value: "₹2.1L", icon: Receipt },
    ],
    actions: [
      {
        label: "Request advance",
        icon: Plus,
        form: {
          title: "Request loan / salary advance",
          description: "Requests above ₹1,00,000 need Finance Head approval.",
          submitLabel: "Submit request",
          success: "Request submitted for approval",
          fields: [
            { name: "type", label: "Type", type: "select", options: ["Salary advance", "Personal loan", "Medical emergency loan"], required: true },
            { name: "amount", label: "Amount (₹)", type: "number", required: true },
            { name: "tenure", label: "Repayment tenure", type: "select", options: ["1 month", "3 months", "6 months", "12 months"], required: true },
            { name: "purpose", label: "Purpose", type: "textarea", required: true },
          ],
        },
      },
    ],
    table: {
      title: "Loan & advance requests",
      tabsOn: "status",
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "type", label: "Type" },
        { key: "amount", label: "Amount", type: "currency", align: "right" },
        { key: "tenure", label: "Tenure", minor: true },
        { key: "repaid", label: "Repaid", type: "progress", minor: true },
        { key: "status", label: "Status", type: "status" },
      ],
      details: [{ key: "purpose", label: "Purpose" }, { key: "emi", label: "Monthly EMI", type: "currency" }],
      rows: pick(9, 4).map((p, i) => {
        const amount = cycle([50000, 150000, 25000, 300000, 80000, 40000], i)
        const tenure = cycle([3, 12, 1, 12, 6, 3], i)
        return {
          id: `LN-${640 + i}`,
          employee: p,
          type: cycle(["Salary advance", "Personal loan", "Salary advance", "Medical emergency loan", "Personal loan"], i),
          amount,
          tenure: `${tenure} months`,
          repaid: cycle([33, 50, 0, 25, 83, 0, 100, 66, 0], i),
          status: cycle(["Active", "Active", "Pending", "Active", "Active", "Requested", "Closed", "Active", "Pending"], i),
          purpose: cycle(["Home renovation", "Medical expenses", "Education fees", "Family emergency"], i),
          emi: Math.round(amount / tenure),
        }
      }),
    },
  },

  "hrms/reimbursements": {
    eyebrow: "HRMS",
    title: "Reimbursements",
    description: "Submit expense claims with bills; managers approve them and Finance pays them in the next payroll.",
    employee: { title: "My Reimbursements", description: "Submit expense claims and track their status.", scope: "self" },
    approvals: true,
    stats: [
      { label: "Claims this month", value: "64", icon: Receipt },
      { label: "Amount claimed", value: "₹3.8L", icon: Wallet },
      { label: "Pending approval", value: "11", icon: Clock },
      { label: "Avg. approval time", value: "1.6 days", delta: "-0.4d", trend: "down", upIsGood: false, icon: Clock },
    ],
    actions: [
      {
        label: "New claim",
        icon: Plus,
        form: {
          title: "New reimbursement claim",
          submitLabel: "Submit claim",
          success: "Claim submitted",
          fields: [
            { name: "category", label: "Category", type: "select", options: ["Travel", "Food", "Internet", "Client meeting", "Medical", "Learning"], required: true },
            { name: "amount", label: "Amount (₹)", type: "number", required: true },
            { name: "date", label: "Expense date", type: "date", required: true },
            { name: "description", label: "Description", type: "text", required: true },
            { name: "bill", label: "Bill / receipt", type: "file" },
          ],
        },
      },
    ],
    table: {
      title: "Claims",
      tabsOn: "status",
      filters: [{ key: "category", label: "Categories" }],
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "category", label: "Category" },
        { key: "description", label: "Description", minor: true },
        { key: "date", label: "Date", type: "date", minor: true },
        { key: "amount", label: "Amount", type: "currency", align: "right" },
        { key: "status", label: "Status", type: "status" },
      ],
      rows: [...pick(10, 1), ...pick(4, 7)].map((p, i) => ({
        id: `RMB-${9100 + i}`,
        employee: p,
        category: cycle(["Travel", "Food", "Internet", "Client meeting", "Medical", "Learning"], i),
        description: cycle(["Cab to client office", "Team lunch", "Broadband – Nov", "Client dinner", "Health check-up", "Udemy course"], i),
        date: cycle(days, i),
        amount: cycle([1450, 3200, 999, 6800, 2500, 3499, 780], i),
        status: cycle(["Pending", "Approved", "Paid", "Pending", "Rejected", "Approved", "Submitted"], i),
      })),
    },
  },

  "hrms/it-declaration": {
    eyebrow: "HRMS",
    title: "IT Declaration",
    description: "Collect investment declarations and proofs for income tax (80C, 80D, HRA, home loan) for FY 2026–27.",
    employee: {
      title: "My IT Declaration",
      description: "Choose your tax regime, declare investments and upload proofs for FY 2026–27.",
      scope: "self",
      stats: [
        { label: "Tax regime", value: "Old", hint: "can switch until 31 Dec", icon: FileText },
        { label: "Declared", value: "₹2.45L", icon: Wallet },
        { label: "Proofs verified", value: "3 / 5", icon: FileCheck2 },
        { label: "Est. monthly TDS", value: "₹16,650", icon: Receipt },
      ],
    },
    approvals: true,
    stats: [
      { label: "Declarations submitted", value: "201 / 236", hint: "85%", icon: FileText },
      { label: "Proofs to verify", value: "47", icon: FileCheck2 },
      { label: "New regime", value: "62%", icon: Users },
      { label: "Window closes", value: "31 Dec", hint: "37 days left", icon: CalendarDays },
    ],
    actions: [
      { label: "Send reminder", icon: Send, role: "admin", toast: "Reminder sent to 35 employees" },
      {
        label: "Add declaration",
        icon: Plus,
        form: {
          title: "Add investment declaration",
          submitLabel: "Save declaration",
          success: "Declaration saved",
          status: "Submitted",
          fields: [
            { name: "section", label: "Section", type: "select", options: ["80C – PPF / ELSS / LIC", "80D – Medical insurance", "HRA – Rent paid", "24(b) – Home loan interest", "80CCD(1B) – NPS"], required: true },
            { name: "amount", label: "Declared amount (₹)", type: "number", required: true },
            { name: "proof", label: "Proof document", type: "file" },
          ],
        },
      },
    ],
    table: {
      title: "Declarations",
      tabsOn: "status",
      columns: [
        { key: "employee", label: "Employee", type: "person" },
        { key: "section", label: "Section" },
        { key: "amount", label: "Declared", type: "currency", align: "right" },
        { key: "regime", label: "Regime", minor: true },
        { key: "status", label: "Status", type: "status" },
      ],
      rows: [...[0, 1, 2, 3, 4].map((i) => ({ p: PEOPLE[0], i })), ...PEOPLE.slice(1, 10).map((p, i) => ({ p, i: i + 5 }))].map(({ p, i }) => ({
        id: `ITD-${700 + i}`,
        employee: p,
        section: cycle(["80C – PPF / ELSS / LIC", "80D – Medical insurance", "HRA – Rent paid", "24(b) – Home loan interest", "80CCD(1B) – NPS"], i),
        amount: cycle([150000, 25000, 240000, 200000, 50000], i),
        regime: p.id === PEOPLE[0].id ? "Old" : cycle(["New", "Old", "New"], i),
        status: cycle(["Verified", "Verified", "Submitted", "Verified", "Pending", "Submitted", "Verified", "Rejected"], i),
      })),
    },
  },

}
