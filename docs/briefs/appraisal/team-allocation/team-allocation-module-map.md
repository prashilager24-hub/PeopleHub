# Module map: Team Allocation

How Team Allocation connects to the rest of People Hub. Companion to `team-allocation.md`.

## Rules applied here
1. **Owns the FL's proposal:** hikes and reasons for their team and themselves, and the team justification.
2. **Works only inside the share** the EL gave; the EL approves.
3. **Amounts are masked by role** like the rest of Appraisal.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Team Allocation** | FL team allocations, own hike, justification, share status DRAFT / SUBMITTED | Budget Split (share), My Appraisal (team appeals) | Budget Split (proposal), My Appraisal (offers after approval) | share status changes, audit per cycle | built |

## Data flow
```
Budget Split ─► SHARE_RECEIVED ─► FL: hikes + reasons + own hike (≤ share) ─► DRAFT ─► SUBMITTED
                                                                                    │
                                                    EL approve ─► team OFFERED (My Appraisal)
                                                    EL send back ─► DRAFT (revise)
```

## How a change ripples
- **Submitted:** the EL sees it in Budget Split.
- **Approved:** the team's offers appear in My Appraisal.
- **Sent back:** returns to DRAFT with the EL's note.
- **A team member rejects and the postponement ends:** their hike returns to the FL's draft.

## Before building on it, answer
1. **Owns:** the FL's allocations and justification.
2. **Takes:** the share and team appeals.
3. **Gives:** the proposal and, after approval, offers.
4. **Records / reacts to:** each status change; reacts to shares, send-backs and returning postponements.
5. **When a dependency changes:** a budget reset clears the share.
