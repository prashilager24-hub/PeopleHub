# Module brief: My Variable Pay

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes My Variable Pay **as built today** (menu **Variable Pay › My Variable Pay**, page `/hub/variable-pay/my`,
> access id `hub_variable_pay_my`). Files: `frontend/src/peoplehub/views/variablePay/VariablePay.tsx` (MyVariablePay),
> `nodejs-backend/src/modules/variablePay/variablePay.service.ts` (mine, myPeriod, send), `variablePay.routes.ts`.
> Role tiers: see `docs/briefs/access-management/access-management.md`.

---

## 1. Purpose
- **Problem and for whom:** every employee (ELs too) sees, for each finished half year, their PMS Score, the payout %
  it earns under the policy and the amount, and appeals for it when eligible.
- **How we know it works:** every eligible person appeals within two half years, and every appeal reaches the Finance
  Head with the same score the PMS Dashboard shows.
- **Must / Should / Later:** Must (built): current half year preview, the last two finished half years, appeal page
  with three tabs, appeal status, Performance Bonus link.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Everyone (Associate / Intern, FL, EL) | Sees their own variable pay; appeals for a finished half year |
| Finance Head | Appeals like everyone; their appeal goes to the Admins |
| Admin / Super Admin | No variable pay of their own |

## 3. Hierarchy for this module
No manager approves. An appeal goes straight to the Finance Head (EL of Strategic Financial Management); the Finance
Head's own appeal goes to the Admins.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | see my current half year's score and expected payout | I know where I stand | Must |
| 2 | Employee | see why I am not eligible, in one line | I know what to improve | Must |
| 3 | Employee | open the appeal: goals and targets by quarter, the calculation, then send | my appeal is clear | Must |
| 4 | Employee | see my appeal's status and history | I know when it is paid | Must |
| 5 | Employee | resend an appeal that was sent back | I can fix it | Must |
| 6 | Employee with a score above 120 % | apply for a Performance Bonus | great work is rewarded | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | — | Half year ends (30 Sep or 31 Mar) | → OPEN for appeal | the last two finished half years | older half years can no longer be appealed |
| 2 | Employee | Appeals (optional note) | OPEN → WITH_FINANCE | — | — |
| 3 | Finance Head | Approves (amount may change with a reason) | WITH_FINANCE → APPROVED | — | — |
| 3b | Finance Head | Sends back with a reason | WITH_FINANCE → RETURNED | — | employee may resend |
| 4 | Finance Head | Marks paid with a date | APPROVED → PAID | — | — |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Variable Pay › My Variable Pay › view | my | my | my | my | menu only | menu only |
| › Appeal for Variable Pay (opens the appeal page) | my (eligible) | my | my | my | — | — |
| › Tab: Goals and targets by quarter | my | my | my | my | — | — |
| › Tab: Variable pay calculation · Variable Pay Policy | my | my | my | my | — | — |
| › Send appeal (disabled until the amount is set up) | my | my | my | my | — | — |
| › Tab: Appeal status · View my appeal | my | my | my | my | — | — |
| › Apply for Performance Bonus (score above 120 %) | my | my | my | my | — | — |

Default grant: every role has `hub_variable_pay_my` read and create.

## 7. Who sees what (data)
| Information | Person | Manager | Finance Head | HR | Super Admin |
|---|---|---|---|---|---|
| PMS Score, payout %, amounts, appeal history | full | status, score, amount (Team Variable Pay) | full | target amount (Eligibility) | full |

## 8. Overrides
None by the employee. HR can set a person's target amount (Eligibility); Finance can change the approved amount with a reason.

## 9. Rules and calculations
- **Period:** half years, April–September (H1) and October–March (H2), for everyone.
- **Target variable a year** = the amount HR set in Eligibility, else current CTC × level % (Associate 10 %, Manager
  20 %, Head / EL 30 %). **Per half year** = a year's amount ÷ 2.
- **PMS Score of the half year** = the PMS engine over its dates (average of its quarter scores, each with its weight).
- **Payout %** from the policy slabs: below 40 → 0 %; 40–50 → 40 %; 50–60 → 50 %; … 90–100 → 90 %; 100 and above → 100 %.
- **Amount** = per half year × payout %.
- **Eligible:** has goal and target results in the half year and a score of at least 40 %. **Set up:** a target amount
  exists (CTC or HR's amount); without it the appeal button stays disabled.
- One appeal per half year (a returned one can be resent).

*Worked example:* CTC ₹10,00,000, Manager → ₹2,00,000 a year → ₹1,00,000 per half year. H1 FY 2026-27 score 76.4 % →
slab 70–80 → 70 % → ₹70,000. Score 104 % → 100 % → ₹1,00,000. Score 125 % → ₹1,00,000 and "Apply for Performance Bonus".

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Appeal | person, half year, dates, department, Goal %, Target %, Goal weight, score, payout %, target, computed, proposed and final amount, note, status, sent at, paid on | yes | amounts | Variable Pay |
| Appeal history | step, action, amount, comment, by, when | yes | amounts | Variable Pay |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Slabs | 0/40/50/…/90/100 | see Variable Pay Policy | Policy update right | No | now | No |
| Level % | 10 / 20 / 30 | fixed in code | developer | — | now | yes (HR amount in Eligibility) |
| Performance Bonus above | 120 % | fixed in code | developer | — | now | No |
| Half years open for appeal | last two | fixed in code | developer | — | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| PMS (engine) | the half year's Goal %, Target %, score | — | on load and when appealing |
| EPA Review | quarter rows and the half year total | — | on the appeal page |
| Appraisal Setup | level and CTC | — | on request |
| Eligibility | HR's target amount | — | on request |
| Variable Pay Policy | slabs | — | on request |
| Variable Pay Overview | approval, send-back, paid | the appeal | each step |
| Growth & Rewards | — | Performance Bonus form, prefilled | on click |

## 13. Dates, periods and windows
H1 April–September, H2 October–March; the last two finished half years can be appealed.

## 14. Notifications and reminders
In the bell: the Finance Head (or Admins) on an appeal; the employee on approval, send-back and payment.

## 15. Reports, overviews and exports
The person's own appeal history.

## 16. Edge cases
No entries → "No goal or target entries in this half year". Only goals or only targets → no score. Not set up → button
disabled with the reason. Score changes after appealing → the appeal keeps the score sent.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| My Variable Pay | everyone | current half year, last two half years with status and action | Keep |
| Appeal for Variable Pay | everyone | tabs Goals and targets by quarter · Variable pay calculation · Appeal status | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users.

## 19. Existing data to bring over
All appeals and their history.

## 20. Out of scope and open questions
- Questions: should a manager comment before Finance decides? Should three half years be open for appeal? (Finance / JB)
