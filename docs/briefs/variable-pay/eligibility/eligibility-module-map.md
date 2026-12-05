# Module map: Eligibility (Variable Pay)

How Variable Pay Eligibility connects to the rest of People Hub. Companion to `eligibility.md`.

## Rules applied here
1. **Owns the per-person yearly amount** (`VariablePayTarget`); only HR / Admin with Eligibility update write it.
2. **Asks, never reaches in:** level and CTC come from Appraisal Setup.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Eligibility** | per-person yearly variable amount and note | Appraisal Setup (level, CTC) | My Variable Pay, Team Variable Pay, Overview (target amount, set up or not) | who last updated each amount | built |

## Data flow
```
Appraisal Setup: CTC × level % ─┐
HR override (yearly, note) ─────┴─► yearly target ─► ÷ 2 per half year ─► every Variable Pay page
```

## How a change ripples
- **Override set or cleared:** the next quote, eligibility check and appeal use the new amount; sent appeals keep theirs.
- **CTC or level changed in Appraisal Setup:** the CTC-based amount changes unless an override is set.

## Before building on it, answer
1. **Owns:** the yearly override amount and note.
2. **Takes:** level and CTC.
3. **Gives:** each person's target to Variable Pay.
4. **Records / reacts to:** who updated it; reacts to nothing.
5. **When a dependency changes:** see "How a change ripples".
