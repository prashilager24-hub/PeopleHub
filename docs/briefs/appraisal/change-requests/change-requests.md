# Module brief: Change Requests

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> Describes Change Requests **as built today** (menu **Appraisal › Change Requests**, page `/appraisal/requests`,
> access id `appr_requests`). Files: `frontend/src/components/appraisal/Requests.tsx`,
> `nodejs-backend/src/modules/appraisal/appraisal.service.ts` (respond, requestsInbox, forwardRequests, decideRequests).

---

## 1. Purpose
- **Problem and for whom:** when accepting their hike, a person can ask for a new designation and / or a new team. The
  FL gives a recommendation (for Associates and Interns) and the EL decides each change.
- **How we know it works:** every request gets a decision from the EL with a comment.
- **Must / Should / Later:** Must (built): request on accept, FL forward with recommendation, EL decision per field.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern | Asks (on accept in My Appraisal) |
| FL | Forwards their team's requests with a comment and support / not support |
| EL | Decides each change (approve / not approve) for the department |
| EL (own) | Adds their own change, recorded as approved (agreed with Management) |

## 3. Hierarchy for this module
Associate / Intern → FL (recommends) → EL (decides). An FL's or a direct report's request goes straight to the EL.
Nobody decides their own request.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Employee | ask for a new designation or team with a comment | my growth is considered | Must |
| 2 | FL | forward it with my recommendation | the EL has my view | Must |
| 3 | EL | approve or not each requested change with a comment | the decision is recorded | Must |

## 5. The flow (statuses)
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | Employee | Accepts the offer with a request | — → REQUESTED | at acceptance | — |
| 2 | FL | Forwards with support / not support | REQUESTED → WITH_EL | — | stays with the FL |
| 3 | EL | Decides per field | WITH_EL → APPROVED / NOT APPROVED | — | stays with the EL |

## 6. Menu, submenus and buttons (the access matrix)
| Menu › Submenu › Button | Associate / Intern | FL | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| Appraisal › Change Requests › view | none | team | dept | all | all |
| › Forward (comment, support / not) | none | team (Associates / Interns) | none | yes | — |
| › Decide designation / team | none | none | dept (not own) | yes | — |

## 7. Who sees what (data)
| Information | Person | FL | EL | HR | Super Admin |
|---|---|---|---|---|---|
| Requested designation / team, comments, recommendation, decision | own decision | team | dept | status | full |

## 8. Overrides
Admin can forward or decide in place of the FL or EL.

## 9. Rules and calculations
- Requests are made only when accepting; the cycle must be ACCEPTED.
- The EL can decide a field only after the FL has forwarded it (for Associates / Interns).
- Each field (designation, team) is decided once.

*Worked example:* Associate asks "Senior Analyst" → FL forwards "Support: leads two client accounts" → EL approves with
"from 1 May".

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by |
|---|---|---|---|---|
| Request | cycle, new designation and comment, new team and comment | one of the two | no | Appraisal |
| Request review | field, reviewer (FL / EL), comment, recommendation or decision, by, when | yes | no | Appraisal |

## 11. Settings: everything the business may change
None today.

## 12. Connections to other modules
| Other module | Takes from it | Gives to it | When |
|---|---|---|---|
| My Appraisal | the request on accept | the decision shown to the person | on accept / decide |
| Access Management | — | (an approved change is applied to the user record by an Admin today) | manual |

## 13. Dates, periods and windows
Per cycle; no deadline.

## 14. Notifications and reminders
Recorded only (no bell): FL told of an Associate's request; EL told of forwarded and direct requests.

## 15. Reports, overviews and exports
The inbox of requests for the FL / EL.

## 16. Edge cases
Rejected offer → no request. EL's own change → recorded as approved. A request asking only for a team → only that
field is decided.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop |
|---|---|---|---|
| Change Requests | FL, EL, Admin | inbox, Forward with recommendation, Approve / Not approve per field | Keep |

## 18. Problems in the old module
To be filled in after talking to an FL and an EL.

## 19. Existing data to bring over
All requests and reviews.

## 20. Out of scope and open questions
- Questions: should an approved change update the user record automatically? (HR / JB)
