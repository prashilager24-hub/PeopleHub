# Module map: HR Postponements

How HR Postponements connects to the rest of People Hub. Companion to `hr-postponements.md`.

## Rules applied here
1. **Owns HR's decision** on each postponement.
2. **The postponement itself** (months, reason, expectations) belongs to the person's response in My Appraisal.
3. **A daily job** returns due postponements to whoever decided the hike.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **HR Postponements** | HR status, comment and approver of each postponement | My Appraisal (rejections) | Team Allocation / Budget Split (returning hikes, via the daily job) | HR_DECISION, STATUS_CHANGE (POSTPONED → SUBMITTED) | built |

## Data flow
```
My Appraisal: Reject (3 / 6 months) ─► POSTPONED, HR PENDING ─► HR: approve / return
                                              │
                              daily job, when the months pass
                                              ▼
                     SUBMITTED ─► FL draft (Team Allocation) or EL (Budget Split) ─► new offer
```

## How a change ripples
- **Offer rejected:** HR and the FL are told; the list shows it.
- **HR decides:** recorded on the response; the postponement date does not change.
- **Months pass:** the hike is cleared and decided again; the round reopens for that person.

## Before building on it, answer
1. **Owns:** HR decisions on postponements.
2. **Takes:** rejections from My Appraisal.
3. **Gives:** returning hikes to the FL or EL.
4. **Records / reacts to:** HR decisions and the return; reacts to rejections and the date.
5. **When a dependency changes:** an EL-decided hike returns to the department's current EL; an FL-team hike returns to
   the FL recorded on the allocation.
