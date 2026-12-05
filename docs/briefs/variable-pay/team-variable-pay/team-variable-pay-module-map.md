# Module map: Team Variable Pay

How Team Variable Pay connects to the rest of People Hub. Companion to `team-variable-pay.md`.

## Rules applied here
1. **Owns nothing;** read only.
2. **Team comes from the Hierarchy** (Access Management); appeals from My Variable Pay; scores from the PMS engine.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Team Variable Pay** | nothing | Access Management (team), My Variable Pay (appeals), PMS engine (last half-year score), Eligibility (set up) | managers (screen) | nothing | built |

## Data flow
```
Access Management team ─┐
Appeals ────────────────┼─► Team: last half year · score · status · appealed · paid
PMS engine ─────────────┘   All appeals: each appeal with its history
```

## How a change ripples
- **An appeal is sent, approved, returned or paid:** the status changes here at the next load.
- **A person joins or leaves the team:** they appear or disappear at once.

## Before building on it, answer
1. **Owns:** nothing.
2. **Takes:** team, appeals, scores.
3. **Gives:** a read-only view.
4. **Records / reacts to:** nothing.
5. **When a dependency changes:** new data at the next load.
