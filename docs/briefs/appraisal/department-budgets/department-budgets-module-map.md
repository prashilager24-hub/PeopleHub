# Module map: Department Budgets

How Department Budgets connects to the rest of People Hub. Companion to `department-budgets.md`.

## Rules applied here
1. **Owns the round's budget and its log.** Only the Finance Head (or Admin) sets or revises it.
2. **Asks, never reaches in:** appeals and totals come from the cycles (My Appraisal); the EL's answer comes from Budget Split.
3. **Every step has a reason** and is kept in the budget log.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Department Budgets** | round per department and period, budget, Finance comment, budget log | My Appraisal (appeals, totals), Department Management (EL), Budget Split (EL's answer) | Budget Split (the budget) | budget log: PROPOSED, REVISED, NEGOTIATE, ACCEPTED, RESET | built |

## Data flow
```
My Appraisal appeals ─► all in, or day 15 ─► READY_FOR_FINANCE
                                                   │ Finance Head: budget + reason
                                                   ▼
                                             BUDGET_WITH_EL ◄──── revise ────┐
                                                   │ EL (Budget Split)        │
                                         accept ───┴─── negotiate ─► BUDGET_NEGOTIATION
                                           ▼
                                    BUDGET_ACCEPTED ─► Budget Split ─► FINALISED
```

## How a change ripples
- **Budget set:** the EL is told; the department's appraisals stop following hierarchy edits.
- **EL negotiates:** back to the Finance Head with the EL's comment and amount.
- **EL resets an accepted budget:** the split is undone and the Finance Head sets it again.
- **People move before the budget:** the department waits again until complete.

## Before building on it, answer
1. **Owns:** rounds, budgets, budget log.
2. **Takes:** appeals, department EL, the EL's answer.
3. **Gives:** the agreed budget to Budget Split.
4. **Records / reacts to:** every budget step; reacts to appeals completing and day 15 passing.
5. **When a dependency changes:** see "How a change ripples".
