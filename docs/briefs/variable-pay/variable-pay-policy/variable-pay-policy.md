# Module brief: Variable Pay Policy

Filled in by: Prashanta Ilager · Business owner: <Finance / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes the Variable Pay Policy **as built today** (opened with the **Variable Pay Policy** button on My Variable
> Pay and the Overview, access id `hub_variable_pay_policy`). Files: `frontend/src/peoplehub/views/variablePay/VariablePay.tsx`
> (policy dialog), `nodejs-backend/src/modules/variablePay/variablePay.service.ts` (slabs, payoutPct, saveSlabs),
> setting `variablePaySlabs` (migration 059).

---

## 1. Purpose
- **Problem and for whom:** one place that says how a PMS Score turns into a variable pay %, and the variable % of each
  level; Finance can change the slabs.
- **How we know it works:** every quote and appeal uses the slabs shown here.
- **Must / Should / Later:** Must (built): read the slabs and level %, edit slabs with checks.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Everyone with My Variable Pay or the Overview | Reads the policy |
| Holder of Policy "update" (Finance / Admin) | Edits the slabs |

## 3. Hierarchy for this module
None. One company-wide policy.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | see which score earns which % | I know my target | Must |
| 2 | Finance | change the slabs | the policy follows the business | Must |

## 5. The flow (statuses)
Not applicable: a setting with one current value.

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Finance Head | Admin | Super Admin |
|---|---|---|---|---|---|---|
| Variable Pay Policy (button) › read | my | my | my | all | all | all |
| › Edit slabs / Save slabs | none | none | none | with Policy update | yes | yes |

## 7. Who sees what (data)
Everyone with access reads the same slabs and level %.

## 8. Overrides
None.

## 9. Rules and calculations
| PMS Score | Variable pay |
|---|---|
| below 40 % | 0 % |
| 40–50 % | 40 % |
| 50–60 % | 50 % |
| 60–70 % | 60 % |
| 70–80 % | 70 % |
| 80–90 % | 80 % |
| 90–100 % | 90 % |
| 100 % and above | 100 % |

- A slab covers "from" up to below "to"; the last slab has no upper end.
- **Checks when saving:** the first slab starts at 0 %; each slab starts where the previous ends; "to" is above
  "from"; the last slab is open-ended; up to 8 slabs.
- A slab may pay "the score itself" (no fixed %) up to a cap (default 120 %).
- **Level %:** Associate 10 %, Manager 20 %, Head / EL 30 % of CTC a year.

*Worked example:* score 67.3 % → slab 60–70 → 60 %.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Slabs | from, to, payout (or cap) | yes | no | Variable Pay Policy (setting) |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Slabs | as in section 9 | 1–8 slabs, contiguous from 0 | Policy update right | No | now (new quotes and appeals) | No |
| Level % | 10 / 20 / 30 | fixed in code | developer | — | now | yes (HR amount in Eligibility) |

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| My Variable Pay, Overview, Team Variable Pay | — | slabs (payout %) | on request |
| Appraisal | level % | — | constant |

## 13. Dates, periods and windows
None.

## 14. Notifications and reminders
None.

## 15. Reports, overviews and exports
The policy page itself.

## 16. Edge cases
Gaps or overlaps between slabs → refused. Appeals already sent keep the slab % they were sent with.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Variable Pay Policy | everyone (read), Finance (edit) | slab table, level %, Edit / Save slabs | Keep |

## 18. Problems in the old module
To be filled in after talking to Finance.

## 19. Existing data to bring over
The current slabs.

## 20. Out of scope and open questions
- Questions: should a slab change need a second approver and apply from the next half year only? (Finance / JB)
