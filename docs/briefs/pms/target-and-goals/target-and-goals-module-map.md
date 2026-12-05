# Module map: Target & Goals

How Target & Goals connects to the rest of People Hub. Companion to `target-and-goals.md`.

## Rules applied here
1. **Owns the entries.** Target entries, goal entries and their supporting documents are written only by Target & Goals
   (and the older Daily Activity form, which shares the same tables).
2. **Asks, never reaches in.** The list of targets and goals with their Expected values comes from Department
   Management; access, team and Emp ID from Access Management.
3. **Others read, never write.** Every score in the app is calculated from these entries.

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Target & Goals** | target entries, goal entries, supporting documents | Department Management (targets, goals, Expected, frequency), Access Management (access, team, Emp ID) | PMS Dashboard, PMS Weightage, EPA Review, Performance Report, Appraisal, Variable Pay (entries behind every score) | each entry with who and when; each document with who uploaded it | built |

## Data flow
```
Department Management: targets / goals + Expected
            │
Person ─► Add (one · multiple · Excel) ─► checks (own target, Emp ID, Expected, numbers, period)
            │                                   │ any row wrong → nothing saved, rows listed
            ▼                                   ▼
      entries saved ─► day rows refreshed ─► calculation engine ─► every PMS score
            │
            └─► documents attached (owner or their leader)
```

## How a change ripples
- **An entry is saved:** the PMS Dashboard, PMS Weightage scores, EPA Review figures, Performance Report, Appraisal and
  Variable Pay all include it at their next load.
- **A goal is saved again (same goal, period, day):** it replaces the earlier value; scores move accordingly.
- **Department Management changes a target's Expected:** new uploads must use the new value; saved entries keep theirs.
- **A person moves sub department:** they can enter only the new sub department's targets; old entries stay.

## Before building on it, answer
1. **Owns:** target entries, goal entries, supporting documents.
2. **Takes:** targets and goals with Expected (Department Management); access, team, Emp ID (Access Management).
3. **Gives:** the entries behind every PMS figure.
4. **Records / reacts to:** records every entry and document with who and when; reacts to nothing.
5. **When a dependency changes:** a changed Expected applies to new uploads; access changes apply at once.
