# Module brief: HR Postponements

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes HR Postponements **as built today** (menu **Appraisal › HR Interaction › HR Postponements**, page
> `/appraisal/hr`, access id `appr_hr`). Files: `frontend/src/components/appraisal/HrPostponements.tsx`,
> `nodejs-backend/src/modules/appraisal/appraisal.service.ts` (hrList, hrDecision), `appraisal.flow.ts` (returnPostponed).

---

## 1. Purpose
- **Problem and for whom:** when an Associate or Intern rejects their offer, they ask to be reviewed again in 3 or 6
  months with a reason and expectations. HR reviews each postponement and approves or returns it.
- **How we know it works:** every postponement has an HR decision; every postponed hike is decided again on time.
- **Must / Should / Later:** Must (built): list, approve / return with comment, automatic return after the months.

## 2. People
| Role or position | What they do in this module |
|---|---|
| HR (HR Operations department, HR roles) | Reviews postponements, approves or returns them |
| Admin | Same as HR |
| FL / EL | Told; decide the hike again when it comes back |

## 3. Hierarchy for this module
Department queue: HR. Nobody decides their own postponement.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | HR | see every postponed appraisal with months, reason and expectations | I can follow up | Must |
| 2 | HR | approve or return it with a comment | the decision is recorded | Must |
| 3 | FL / EL | get the hike back to decide after the months | the person is reviewed again | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | Associate / Intern | Rejects: 3 or 6 months, reason, expectations | OFFERED → POSTPONED, HR PENDING | — | — |
| 2 | HR | Approves / returns with a comment | HR PENDING → APPROVED / RETURNED | — | stays pending |
| 3 | — | Months pass | POSTPONED → SUBMITTED; back to the FL (EL approves) or the EL | 3 or 6 months after rejecting | — |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | HR | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Appraisal › HR Interaction › HR Postponements › view | none | none | none | all | all | all |
| › Approve / Return (comment) | none | none | none | all (not own) | all | view |

The menu item shows for HR only when there is at least one postponement.

## 7. Who sees what (data)
| Information | Person | FL | EL | HR | Super Admin |
|---|---|---|---|---|---|
| Months, reason, expectations, HR decision | full | team | dept | full | full |
| Amounts | own | team | dept | none | full |

## 8. Overrides
None.

## 9. Rules and calculations
- Postponed until = date of rejecting + 3 or 6 calendar months (a missing day moves to the month's last day).
- On that date the approved hike is cleared and the person goes back to whoever decided it.

*Worked example:* Rejected on 31 Aug 2026, 6 months → back on 28 Feb 2027 to the FL's Team Allocation draft.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Response (reject) | months, reason, expectations, comment, HR status, HR comment, HR approver | yes | no | Appraisal |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Postponement choices | 3 or 6 months | fixed in code | developer | — | now | No |
| Who is HR | HR Operations department + env `APPRAISAL_HR_ROLE_IDS` | — | Admin / developer | No | now | No |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| My Appraisal | the rejection | HR decision shown | on reject / decide |
| Team Allocation / Budget Split | — | the returning hike | after the months |

## 13. Dates, periods and windows
3 or 6 months from the date of rejecting; a daily job returns due postponements.

## 14. Notifications and reminders
Recorded only (no bell): HR and FL told when an offer is rejected; FL or EL told when a postponed hike comes back.

## 15. Reports, overviews and exports
The list of postponements with status.

## 16. Edge cases
HR returns it → the person stays postponed; the return is recorded. When the postponement ends, the hike goes back to
the FL recorded on the person's allocation (an FL-team hike) or to the department's EL (an EL-decided hike).

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| HR Postponements | HR, Admin | list (person, months, until, reason, expectations, status), Approve / Return | Keep |

## 18. Problems in the old module
To be filled in after talking to HR.

## 19. Existing data to bring over
All rejections and HR decisions.

## 20. Out of scope and open questions
- Questions: what should "Returned" lead to (talk to the person, cancel the postponement)? (HR / JB)
