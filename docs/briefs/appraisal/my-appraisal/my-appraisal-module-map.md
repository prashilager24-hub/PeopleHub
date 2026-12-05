# Module map: My Appraisal

How My Appraisal connects to the rest of People Hub. Companion to `my-appraisal.md`.

## Rules applied here
1. **Owns the person's cycle:** appeal, hikes they enter, their answer to the offer, their change request.
2. **Asks, never reaches in:** level, CTC and cycle month from Appraisal Setup; assessors and department from Access
   Management; quarter figures from EPA Review (`epaRows`, `epaTotal`).
3. **Amounts are masked by the server** (`maskCycle`) for every role that may not see them.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **My Appraisal** | appraisal cycle per person and period, expected / target hike, self review, response, change request | Appraisal Setup, Access Management, EPA Review / PMS | Department Budgets (appeals), Team Allocation / Budget Split (who to decide), Change Requests, HR Postponements | CYCLE_CREATED, SELF_DRAFT, SELF_SUBMIT, STATUS_CHANGE, CHANGE_REQUESTED (audit trail, no amounts) | built |

## Data flow
```
Appraisal Setup (level, CTC, cycle) + Access Management (assessors, department)
        │  1 April / 1 October
        ▼
EMPLOYEE_OPEN ─► appeal (expected, target, why) ─► SUBMITTED ─► Department Budgets
                                                         │
                       Budget Split / Team Allocation decide the hike
                                                         ▼
                                                     OFFERED
                                   ┌─────────────────────┴──────────────────┐
                              ACCEPTED (+ change request)          POSTPONED (Associate / Intern)
                                   │                                          │
                            Change Requests                     HR Postponements → back after 3 / 6 months
```

## How a change ripples
- **Appeal submitted:** when every appeal of the department is in (or day 15 passes) the department goes to the
  Finance Head.
- **Level or CTC changed in Appraisal Setup before submit:** the open cycle and any typed hike follow it.
- **Manager, EL or department changed:** followed until the department's budget is set; frozen after.
- **Offer rejected:** HR and the FL are told; after the months, the FL or EL decides again.

## Before building on it, answer
1. **Owns:** cycles, appeals, hikes entered, responses, change requests.
2. **Takes:** setup data, hierarchy, quarter figures.
3. **Gives:** appeals and answers to the budget and decision steps.
4. **Records / reacts to:** every status change in the audit trail; reacts to setup and hierarchy edits until the
   budget is set.
5. **When a dependency changes:** see "How a change ripples".
