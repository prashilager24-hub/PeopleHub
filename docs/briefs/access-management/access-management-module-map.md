# Module map: Access Management (Access & Org) in People Hub

How the Access Management module of this application fits with the other modules: what it owns, what it takes and
gives, and what happens when it changes. Companion to `docs/briefs/access-management/access-management.md` (the module brief).
Update both in the same pull request whenever Access Management's connections change.

## Rules
1. **One owner per thing.** Every table and record type belongs to exactly one module. Only the owner writes it.
   Access Management owns people, roles, grants and the reporting ladder; other modules only read them.
2. **Others ask, never reach in.** Other modules get access and hierarchy answers through Access Management's services
   (`can`, `requireModule`, `hierarchyTeamOf`, `teamOfPerson`, `assessorsOf`), not by rebuilding the rules themselves.
3. **Changes are recorded.** Every change to a role, department access, a person's grants, the CEO / CBO or two-factor is
   written to the access change log (who, what, when).
4. **Platform services are shared, never rebuilt:** sessions, settings, audit, notifications, mail. Access Management
   uses them; it does not make its own.
5. **Changes ripple on purpose.** Each change below says what happens to the other modules. "Nothing" is written down
   where that is the answer.

## The modules

| Module | Owns | Takes from | Gives to | Records | Status |
|---|---|---|---|---|---|
| **Platform** | sessions, sign-in codes, sign-in events, settings, mail, rate limits | Access & Org (who the person is, active or not) | everyone | sign-in events, setting changes | built |
| **Access & Org: Access Management** | people (user records), roles and user types, user roles (CEO, CBO, Finance Head, HR Manager), department access, personal grants and blocks, the reporting ladder (assessors), CEO / CBO, two-factor setting, invitations, access change log | Platform (sessions, settings, mail), Department Management (departments and their EL / FL) | everyone: who may open what, who is whose manager and EL, a person's team, user type and cycles | access change log (role, department, user, security changes); invitations sent | built |
| **Access & Org: Department Management** | departments, sub-departments (TM-D / TM-SD IDs), their EL and FL, members | Access Management (people) | Access Management (department access, fallback assessors), every module (department names) | — | built |
| **PMS** (Target & Goals, PMS Dashboard, PMS Weightage, EPA Review) | goals and targets entries, weightage, EPA reviews, scores | Access Management (access, team, assessors, user type), Department Management | Appraisal, Variable Pay, My Space, Performance Report | — | built |
| **Appraisal** | appraisal setup (level, CTC, cycle), cycles, appeals, budgets, split, allocation, offers, requests | Access Management (access, assessors, positions such as Finance Head), PMS | — | — | built |
| **Variable Pay** | requests, decisions, payments, eligibility, slabs | Access Management (access, team, cycles), PMS, Appraisal (level, CTC) | — | — | built |
| **My Space** | nothing of its own | Access Management (team, manager, photo), HRMS (leave, holidays), PMS | — | — | built |
| **Dashboards / Performance Report** | nothing of its own | Access Management (scope: my / team / company), PMS | — | — | built |
| **Location** | sign-in and in-app location events, place names | Access Management (people) | Admin › User Locations, My Space | location events | built |
| **HRMS** | leave, attendance, probation, exit, documents, onboarding, team change | Access Management (reporting manager, access) | My Space | — | built |
| **Talent Acquisition, Assets & IT, L&D, Ideabox, Events, Support** | their own records | Access Management (access, people) | My Space | — | partly built |

## What Access Management gives, and how
| Who asks | What they get | How |
|---|---|---|
| Every API route | "may this person do this action on this module?" | `requireModule(module, action)` → `can()` |
| The menu (frontend) | the person's effective modules and actions | `GET /access/me` at sign-in and on every page load |
| PMS, Variable Pay, Appraisal, My Space, Dashboards | a person's team (Admin / Super Admin: the whole company unless they lead people) | `hierarchyTeamOf`, `teamOfPerson`, `teamOrCompany` |
| PMS (EPA, Weightage), Appraisal | accessor 1 and 2 of a person | `assessorsOf`, `assessorsOfMany` |
| Appraisal, Variable Pay | joining date, appraisal and variable cycles, positions (Finance Head, HR Manager) | the user record |
| Platform (sign-in) | whether the account is active, two-factor on or off for the person | the user record, `twoFactorRequired` |
| Top bar (Switch User) | who may switch (Super Admin type) and the people to switch to | `GET /user/switch-options` |

## How a change ripples
- **A role's modules change:** everyone with that role sees the new menu at their next page load; their API calls are
  allowed or refused straight away. No data in other modules changes.
- **A department gets or loses access:** the same, for everyone who belongs to or leads that department.
- **A person gets a grant or a block:** the same, for that person only. A block on View removes the whole module.
- **A person's manager or EL changes:** their accessor 1 and 2 change at once. EPA feedback, PMS Weightage and team
  pages follow the new leader immediately, including the current quarter; records already saved keep who wrote them.
- **A person moves department:** their department access changes at once; the department's EL / FL become their
  fallback assessors if none is named.
- **A person is deactivated:** they cannot sign in; their records in every module stay; they drop out of team lists
  and are skipped as an assessor (the next person in the chain, or the department's leader, stands in).
- **A role is removed:** only possible when nobody holds it; nothing else changes.
- **The CEO / CBO changes:** ELs with nobody named as their reviewer are reviewed by the new CEO / CBO from then on.
- **Two-factor default changes:** applies from each person's next sign-in; people with their own on / off keep it.

## Before building on Access Management, answer
1. **What does it own?** People, roles and user types, user roles, department access, personal grants and blocks, the
   reporting ladder, the CEO / CBO, the two-factor setting, invitations and the access change log.
2. **What does it take, from whom, and how?** Departments and their leaders from Department Management (read on
   request); sessions, settings and mail from Platform.
3. **What does it give, to whom?** Access answers to every route and the menu; teams and assessors to PMS, Appraisal,
   Variable Pay, My Space and Dashboards; cycles and positions to Appraisal and Variable Pay; account status and
   two-factor to sign-in.
4. **What does it record, and what does it react to?** It records every access change in its change log and every
   invitation sent. It reacts to nothing: other modules read its answers when they need them.
5. **What happens to it when each module it depends on changes?** A new or renamed department in Department Management
   appears in Department access and in the user form; a removed department's access stops applying. Platform changes
   (session length, mail) do not change Access Management's data.
