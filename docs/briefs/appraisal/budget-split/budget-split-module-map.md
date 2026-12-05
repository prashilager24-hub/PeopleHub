# Module map: Budget Split

How Budget Split connects to the rest of People Hub. Companion to `budget-split.md`.

## Rules applied here
1. **Owns the EL's decisions:** the budget answer, the split (own, direct, FL shares), approvals and send-backs.
2. **Only the department's EL changes it;** Finance, Admin and Super Admin view.
3. **Money comes down:** a split can never exceed the agreed budget; a share never exceeds what the EL gave.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Budget Split** | allocations (EL own, EL direct), FL shares and their status | Department Budgets (budget), My Appraisal (appeals), Department Management (FLs), Team Allocation (proposals) | Team Allocation (shares), My Appraisal (offers), Department Budgets (answer, final split) | budget log entries, share status changes, audit per cycle | built |

## Data flow
```
Department Budgets ─► BUDGET_WITH_EL ─► EL: accept / negotiate
                                             │ accept
                                             ▼
             split: own hike · direct reports · FL shares (≤ budget) ─► send
                         │                         │
                    OFFERED (own, direct)     Team Allocation (FL) ─► proposal
                                                   │
                                  EL approve ─► team OFFERED   |   send back ─► FL revises
                                             ▼
                                         FINALISED
```

## How a change ripples
- **EL accepts:** splitting opens; Finance is told.
- **EL sends the split:** FLs see their share in Team Allocation; the EL's own and direct hikes become offers.
- **EL approves a proposal:** that FL's team gets offers in My Appraisal.
- **EL resets:** shares and undecided allocations clear; Finance sets the budget again.

## Before building on it, answer
1. **Owns:** allocations, shares, approvals.
2. **Takes:** budget, appeals, FLs, proposals.
3. **Gives:** shares to FLs, offers to people, the final split to Finance.
4. **Records / reacts to:** each decision; reacts to the budget arriving and proposals being submitted.
5. **When a dependency changes:** a postponed hike returning reopens that person's decision.
