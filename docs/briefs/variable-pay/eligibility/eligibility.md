# Module brief: Eligibility (Variable Pay)

Filled in by: Prashanta Ilager · Business owner: <HR / Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Variable Pay Eligibility **as built today** (menu **Variable Pay › Eligibility**, page
> `/hub/variable-pay/eligibility`, access id `hub_variable_pay_eligibility`). Files:
> `frontend/src/peoplehub/views/variablePay/VariablePay.tsx` (eligibility), `nodejs-backend/src/modules/variablePay/variablePay.service.ts`
> (eligibility, setEligibility), table `VariablePayTarget`.

---

## 1. Purpose
- **Problem and for whom:** HR sees each person's target variable pay (from CTC and level) and can set a different
  yearly amount for a person, with a note.
- **How we know it works:** everyone who should get variable pay has an amount ("set up") before their half year ends.
- **Must / Should / Later:** Must (built): list, override amount with note, clear override.

## 2. People
| Role or position | What they do in this module |
|---|---|
| HR / Admin (Eligibility update) | Set or clear a person's yearly amount |
| Others with Eligibility read | View |

## 3. Hierarchy for this module
Department queue: HR. No approver.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | HR | see each person's level, level %, CTC, yearly and half-year target, and its source | I know who is set up | Must |
| 2 | HR | set a yearly amount different from CTC × level % with a note | special cases are handled | Must |
| 3 | HR | clear it | the CTC-based amount applies again | Must |

## 5. The flow (statuses)
Not applicable: a value per person. Source shows **CTC** (worked out) or **Override** (HR's amount); none = not set up.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | HR | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|---|
| Variable Pay › Eligibility › view | none | none | none | all | with grant | all | all |
| › Edit yearly amount / note › Save | none | none | none | all | with grant | all | all |

## 7. Who sees what (data)
| Information | HR | Finance Head | Admin | Super Admin |
|---|---|---|---|---|
| CTC, level, yearly and half-year target, override, note | full | with grant | full | full |

## 8. Overrides
The yearly amount set here replaces CTC × level % for that person.

## 9. Rules and calculations
- Yearly target = HR's amount if set, else current CTC × level % (10 / 20 / 30); per half year = yearly ÷ 2.
- Everyone is on half years (April–September, October–March).
- Admin accounts are not listed.

*Worked example:* CTC ₹12,00,000, Associate → ₹1,20,000 a year (₹60,000 per half year). HR sets ₹1,50,000 "retention
agreement" → ₹75,000 per half year.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Variable pay target | person, yearly amount, note, updated by | amount | yes | Eligibility |
| Level, CTC | — | — | yes | Appraisal Setup (read here) |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Per-person yearly amount | none (CTC-based) | ₹0–₹100 crore | HR / Admin | No | now | it is the exception |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| Appraisal Setup | level, CTC | — | on request |
| My Variable Pay, Overview, Team Variable Pay | — | each person's target (set up or not) | on request |

## 13. Dates, periods and windows
None; applies to the next quote and appeal.

## 14. Notifications and reminders
None.

## 15. Reports, overviews and exports
The eligibility list.

## 16. Edge cases
No CTC and no override → not set up (appeal button disabled). Override cleared → CTC-based amount again. Appeals
already sent keep their amounts.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Eligibility | HR, Admin | list (person, cycle, level, level %, CTC, override, yearly, per half year, source), Save per row | Keep |

## 18. Problems in the old module
To be filled in after talking to HR.

## 19. Existing data to bring over
Existing overrides in `VariablePayTarget`.

## 20. Out of scope and open questions
- Questions: should overrides need Finance approval? Should they have an end date? (HR / Finance / JB)
