# Module map: Variable Pay Overview

How the Variable Pay Overview connects to the rest of People Hub. Companion to `variable-pay-overview.md`.

## Rules applied here
1. **Owns Finance's decisions** on appeals: approve (final amount), send back, paid on.
2. **Nobody decides their own appeal;** the Finance Head's goes to an Admin.
3. **Every decision is in the appeal history** with who, when, amount and reason.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Variable Pay Overview** | decisions on appeals (status, final amount, paid on) | My Variable Pay (appeals), PMS engine, Eligibility, Policy, Access Management | My Variable Pay (decision), Team Variable Pay (status), Payroll later | APPROVED, RETURNED, PAID in the history; bell notifications | built |

## Data flow
```
Appeals (WITH_FINANCE) ─► Finance Head: Approve (amount, reason if changed) ─► APPROVED ─► Mark paid ─► PAID
                       └► Send back (reason) ─► RETURNED ─► employee resends
Everyone (last half year) ─► eligible / not eligible with reasons
```

## How a change ripples
- **Approved / returned / paid:** the employee is told in the bell; My and Team Variable Pay show it.
- **Slabs or target amounts change:** new appeals and the All employees tab use them; decided appeals keep their figures.

## Before building on it, answer
1. **Owns:** decisions and payment dates.
2. **Takes:** appeals, scores, amounts, slabs.
3. **Gives:** decisions to the employee and managers.
4. **Records / reacts to:** every decision; reacts to new and resent appeals.
5. **When a dependency changes:** see "How a change ripples".
