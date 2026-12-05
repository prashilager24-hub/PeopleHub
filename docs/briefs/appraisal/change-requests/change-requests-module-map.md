# Module map: Change Requests

How Change Requests connects to the rest of People Hub. Companion to `change-requests.md`.

## Rules applied here
1. **Owns requests and their reviews** (FL recommendation, EL decision).
2. **Asks, never reaches in:** who the FL and EL are comes from the person's cycle and Department Management.
3. **Nobody decides their own request.**

## Place in the module map
| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Change Requests** | designation / team requests, FL recommendations, EL decisions | My Appraisal (request on accept), Budget Split / Team Allocation (who decided the hike) | My Appraisal (decision shown) | CHANGE_REQUESTED, CHANGE_FORWARDED, CHANGE_DECIDED | built |

## Data flow
```
My Appraisal: Accept + request ─► Associate / Intern ─► FL forwards (support / not) ─► EL decides
                                 └► FL / direct report ──────────────────────────────► EL decides
                                 └► EL own ─► recorded as approved
```

## How a change ripples
- **Approved:** recorded on the cycle; the user record is changed by an Admin in Access Management.
- **Not approved:** recorded with the EL's comment; nothing else changes.

## Before building on it, answer
1. **Owns:** requests and reviews.
2. **Takes:** the request, the FL and EL of the cycle.
3. **Gives:** decisions back to My Appraisal.
4. **Records / reacts to:** requested, forwarded, decided; reacts to an accepted offer with a request.
5. **When a dependency changes:** an Associate's request stays with the FL recorded on their allocation; the decision is
   the department's EL's.
