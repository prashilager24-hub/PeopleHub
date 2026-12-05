# Module brief: Variable Pay Overview

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes the Variable Pay Overview **as built today** (menu **Variable Pay › Variable Pay Overview**, page
> `/hub/variable-pay/finance`, access id `hub_variable_pay_finance`). Files:
> `frontend/src/peoplehub/views/variablePay/VariablePay.tsx` (overview), `nodejs-backend/src/modules/variablePay/variablePay.service.ts`
> (overview, financeApprove, financeReturn, markPaid).

---

## 1. Purpose
- **Problem and for whom:** the Finance Head sees every employee's variable pay (appealed, approved, paid) by year or
  quarter, approves appeals, sends them back and marks them paid.
- **How we know it works:** every appeal is decided and every approved one is marked paid with a date.
- **Must / Should / Later:** Must (built): filters, totals per bucket, Appeals tab with bulk approve and mark paid,
  send back, All employees tab with eligibility.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Finance Head (EL of Strategic Financial Management) | Approves, sends back, marks paid |
| Admin | Same; approves the Finance Head's own appeal |
| Finance roles (env) | Same as Finance |

## 3. Hierarchy for this module
Employee → Finance Head. Nobody approves their own appeal; the Finance Head's appeal goes to an Admin.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Finance Head | filter by years and quarters, group by quarter or year | I see totals for the period | Must |
| 2 | Finance Head | approve many appeals at once, changing an amount with a reason | decisions are quick and traceable | Must |
| 3 | Finance Head | send an appeal back with a reason | the person can fix it | Must |
| 4 | Finance Head | mark approved appeals paid with a date | payment is recorded | Must |
| 5 | Finance Head | see every employee's last half year, eligible or not, with the reason | nobody is missed | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | Employee | Appeals | — → WITH_FINANCE | — | — |
| 2 | Finance | Approves (final amount) | WITH_FINANCE → APPROVED | — | stays waiting |
| 2b | Finance | Sends back (reason) | WITH_FINANCE → RETURNED | — | employee may resend |
| 3 | Finance | Marks paid (date) | APPROVED → PAID | — | — |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Variable Pay › Variable Pay Overview › view | none | none | none | all | all | all (view) |
| › Filters: years, quarters, group by | none | none | none | all | all | all |
| › Variable Pay Policy (button) | none | none | none | all | all | all |
| › Tab: Appeals › select › Approve N | none | none | none | all (not own) | all | none |
| › Tab: Appeals › change amount (reason) | none | none | none | all (not own) | all | none |
| › Tab: Appeals › Send back (reason) | none | none | none | all (not own) | all | none |
| › Tab: Appeals › select › Mark N paid (date) | none | none | none | all | all | none |
| › Tab: All employees (eligible / not eligible, reasons) | none | none | none | all | all | all |

## 7. Who sees what (data)
| Information | Finance Head | Admin | Super Admin |
|---|---|---|---|
| Every appeal, amounts, scores, history; everyone's eligibility | full | full | full |

## 8. Overrides
Finance may change the approved amount between ₹0 and the target × the highest payout (100 %), with a reason.

## 9. Rules and calculations
- Totals per bucket: number of appeals, appealed (computed), approved (final), paid, pending.
- Approving a different amount needs a reason; the Finance Head cannot decide their own (an Admin does).
- All employees: each person's last finished half year, score, payout %, target and expected amount, eligible or not
  with the reason (see My Variable Pay for the rules).

*Worked example:* Approve 12 appeals for Q3 2026 at once; for one, change ₹70,000 to ₹60,000 with "partial half year".

## 10. Information we keep
Uses the appeals and history owned by My Variable Pay; writes the decision fields (status, final amount, paid on) and
history rows (APPROVED, RETURNED, PAID).

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Finance Head | EL of Strategic Financial Management | one person | Admin (Department Management) | No | now | No |
| Extra Finance roles | env `APPRAISAL_FINANCE_ROLE_IDS` | role ids | developer | — | now | No |
| Approvals per action | up to 500 | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| My Variable Pay | appeals | decisions, payment | each step |
| PMS engine, Eligibility, Policy | everyone's last half-year score and amounts | — | on request |
| Payroll (later) | — | paid amounts | not yet |

## 13. Dates, periods and windows
Buckets by calendar quarter or year of the half year's end.

## 14. Notifications and reminders
In the bell: the employee on approval (amount), send-back (reason) and payment (date).

## 15. Reports, overviews and exports
Totals per quarter or year; appeals list; everyone list.

## 16. Edge cases
Own appeal → refused for the Finance Head. Approving a non-waiting appeal → refused. Marking a non-approved appeal paid
→ refused.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Variable Pay Overview | Finance, Admin | filters, totals, tabs Appeals · All employees, Approve / Send back / Mark paid, Policy | Keep |

## 18. Problems in the old module
To be filled in after talking to the Finance Head.

## 19. Existing data to bring over
All appeals and their history.

## 20. Out of scope and open questions
- Questions: should approved amounts flow to Payroll automatically? (Finance / JB)
