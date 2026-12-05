# Module map: Variable Pay Policy

How the Variable Pay Policy connects to the rest of People Hub. Companion to `variable-pay-policy.md`.

## Rules applied here
1. **Owns the slabs** (setting `variablePaySlabs`); only the Policy update right changes them.
2. **Every module asks it** (`slabs()`, `payoutPct()`) instead of keeping its own table.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Variable Pay Policy** | payout slabs | Appraisal (level %) | My Variable Pay, Team Variable Pay, Variable Pay Overview (payout %) | the current setting | built |

## Data flow
```
Finance ─► Edit slabs (checks: from 0, contiguous, open-ended, ≤ 8) ─► setting
                                                                        │
                       PMS Score ─► payoutPct() ─► My Variable Pay · Overview · Team Variable Pay
```

## How a change ripples
- **Slabs saved:** new quotes, eligibility and appeals use them at once; appeals already sent keep their snapshot.

## Before building on it, answer
1. **Owns:** the slabs.
2. **Takes:** level % from Appraisal.
3. **Gives:** payout % to every Variable Pay page.
4. **Records / reacts to:** the current setting; reacts to nothing.
5. **When a dependency changes:** level % changes would need a code change.
