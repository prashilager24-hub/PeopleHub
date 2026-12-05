# Module map: My Variable Pay

How My Variable Pay connects to the rest of People Hub. Companion to `my-variable-pay.md`.

## Rules applied here
1. **Owns the person's appeals** and their history; only the person creates or resends one.
2. **Asks, never reaches in:** the score from the PMS engine, quarter rows from EPA Review, level and CTC from
   Appraisal Setup, the target amount from Eligibility, slabs from the Policy.
3. **The appeal keeps a snapshot** of the score, slab and amounts at the moment it is sent.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **My Variable Pay** | variable pay appeals and their history | PMS engine, EPA Review, Appraisal Setup, Eligibility, Variable Pay Policy, Access Management | Variable Pay Overview (appeals), Team Variable Pay (status), Growth & Rewards (Performance Bonus link) | SENT, RESENT in the appeal history; bell notifications | built |

## Data flow
```
PMS engine (half-year score) ─┐
Policy slabs ─────────────────┼─► payout % ─► amount = per half year × payout %
Eligibility / Appraisal Setup ┘                 │
                                                ▼
     eligible + set up ─► Appeal ─► WITH_FINANCE ─► Variable Pay Overview
                                                       │
                          APPROVED ─► PAID   |   RETURNED ─► resend
```

## How a change ripples
- **Appeal sent:** the Finance Head (or Admins) is told in the bell; Team Variable Pay shows the status.
- **Entries or weights change after sending:** the appeal keeps its snapshot; the next half year uses new figures.
- **Slabs change:** new quotes and appeals use the new slabs; sent appeals keep theirs.
- **HR changes the target amount:** the next quote and appeal use it.

## Before building on it, answer
1. **Owns:** appeals and history.
2. **Takes:** score, quarter rows, level, CTC, target amount, slabs.
3. **Gives:** appeals to Finance, status to managers, a link to Performance Bonus.
4. **Records / reacts to:** sent and resent; reacts to returns.
5. **When a dependency changes:** see "How a change ripples".
