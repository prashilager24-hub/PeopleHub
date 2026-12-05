# Module brief: Access Management

Filled in by: Prashanta Ilager · Business owner: <HR / JB> · Date: 5 Dec 2026
Reviewed by JB: not yet · Sections 5–9 signed off by the business owner: not yet

> This brief describes the Access Management module **as it is built today** in People Hub (menu **Admin › Access
> Management**, page `/access`). Old screens and files looked at: `frontend/src/pages/accessManagement.tsx`,
> `frontend/src/components/access/*`, `nodejs-backend/src/modules/access/*`, `nodejs-backend/src/modules/auth/*`.

**Role tiers in this app.** Every role belongs to one **user type**: Super Admin, Admin, Executive Leader (EL),
Functional Leader (FL), Manager, Lead, Associate, Intern. On top of the user type a person may hold one **user role**
(position): CEO, CBO, Finance Head, HR Manager. Mapping to the agreed tiers: Super Admin = Super Admin (CEO);
Admin ≈ Super EL (CEO / CBO, Finance, HR); EL = EL; FL / Manager / Lead = Manager; Associate / Intern = Employee.

---

## 1. Purpose
- **What problem does it solve, and for whom?** It decides who can sign in, who can open which module and page, and what
  they can do there (view, add, change, remove). It also holds the people records (user type, department, manager,
  EL, cycles), the reporting ladder used by every review in the app, and the two-factor sign-in setting. Used by the
  Super Admin and Admins; everyone else feels its effect in the menu they see.
- **How will we know it works?** Each person's menu shows exactly the modules their role allows, with no manual fixes;
  every change of access is recorded with who made it and when.
- **Must / Should / Later:** Must (built): users, roles, department access, per-person exceptions, hierarchy,
  two-factor, invitations, change log. Should: a fuller change history per user. Later: approval step for access changes.

## 2. People
| Role or position | What they do in this module |
|---|---|
| Associate / Intern | Nothing here. Their menu follows what this module gives them. |
| Lead / Manager / FL | Nothing here. Their team (for team pages elsewhere) comes from the Hierarchy built here. |
| EL | Nothing here. Their team and their own reviewer come from the Hierarchy. |
| Admin | Full use of the module: add and edit users, roles, department access, exceptions, two-factor, invitations. |
| Super Admin | Everything an Admin does. Always has full access; cannot be locked out. Only the Super Admin can use Switch User. |
| CEO / CBO (user role) | Named in the Hierarchy as the reviewer of Executive Leaders. |

## 3. Hierarchy for this module
- **Which chain does it follow?** This module **owns** the chain. Each person has up to two assessors, taken from the
  **Reporting manager** and **Executive Leader** named on their user record, the junior one first; the second has the
  final word.

  | Person's level | Accessor 1 | Accessor 2 |
  |---|---|---|
  | Associate / Intern | their Reporting manager (FL / Manager) | their EL |
  | FL / Manager / Lead | their EL (or whoever is named) | a second person only if named |
  | EL | whoever is named, else the CEO / CBO | normally none |
  | Admin (CEO / CBO) | none (not reviewed) | none |

- **Fallback when one is missing:** the department's FL / EL stand in; for an EL with nobody named, the CEO / CBO.
- **Special cases:** a person is never their own assessor; inactive people are skipped; the Hierarchy tab lists people
  with no assessor under "Missing".
- **Mid-period moves:** changing the manager, EL or department on the user record takes effect immediately for every
  module that reads the hierarchy.
- **This module itself** has no approval chain: an Admin's change takes effect at once and is logged.

## 4. Use cases
| # | As a … | I want to … | So that … | Must / Should / Later |
|---|---|---|---|---|
| 1 | Admin | add a user with type, role, department, manager, EL, cycles | they can sign in and appear in the right teams | Must |
| 2 | Admin | invite selected users by email with a temporary password | they can sign in without me sharing passwords | Must |
| 3 | Admin | deactivate or reactivate a user | a leaver can no longer sign in | Must |
| 4 | Admin | create a role and tick the modules and actions it gives | a group of people gets the same access | Must |
| 5 | Admin | give a whole department a module its members' roles lack | a team gets a tool without changing each role | Must |
| 6 | Admin | grant or block one module for one person | exceptions don't need a new role | Must |
| 7 | Admin | see why a person has or lacks access (role, department, grant, block) | I can answer "why can't I see X?" | Must |
| 8 | Admin | see who reviews whom and fix missing assessors | reviews go to the right people | Must |
| 9 | Admin | set two-factor on or off for everyone, with per-person overrides | sign-in is as strict as we need | Must |
| 10 | Super Admin | open the app as another person (Switch User) | I can check what they see | Must |
| 11 | Admin | see the recent access changes | changes are traceable | Must |

## 5. The flow (statuses)
**A user**
| Step | Who | Does what | Status before → after | Deadline / window | If late or missed |
|---|---|---|---|---|---|
| 1 | Admin | Adds the user (temporary password) | — → ACTIVE, must change password | — | — |
| 2 | Admin | Sends the invitation (optional) | ACTIVE → ACTIVE, invited (date and sender kept) | — | Can be resent; a new temporary password each time |
| 3 | Person | First sign-in sets their own password | must change password → normal | — | Cannot use the app until they do |
| 4 | Admin | Deactivates | ACTIVE → INACTIVE (cannot sign in) | — | — |
| 5 | Admin | Archives | INACTIVE → ARCHIVED (treated as unknown at sign-in) | — | — |

**A role**: ACTIVE → REMOVED (archived). A role still held by anyone cannot be removed.

- **Send-back:** not applicable (no approvals in this module).
- **Final state:** an archived user or role stays in the database; nothing is deleted.

## 6. Menu, submenus and buttons (the access matrix)
Access module id: `accessmgmt` with actions read / create / update / delete. Default grants below; any role can be
given more in the Roles tab.

| Menu › Submenu › Button | Associate / Intern | Lead / Manager / FL | EL | Admin | Super Admin | Positions / named people |
|---|---|---|---|---|---|---|
| Admin › Access Management › view | none | none | none | all | all | |
| › Users › list, search, filter by type and status | none | none | none | all | all | |
| › Users › Add user | none | none | none | all | all | |
| › Users › Edit user | none | none | none | all | all | |
| › Users › Access (grants / blocks for one person) | none | none | none | all | all (not on Super Admin) | |
| › Users › Activate / Deactivate | none | none | none | all | all (not the last active Super Admin) | |
| › Users › Send invitation (selected users) | none | none | none | all | all | |
| › Users › Two-factor per person (default / on / off) | none | none | none | all | all | |
| › Roles › view | none | none | none | all | all | |
| › Roles › New role / Edit | none | none | none | all | all (system roles read-only) | |
| › Roles › Remove | none | none | none | all | all (not Super Admin; not while in use) | |
| › Department access › view / edit | none | none | none | all | all | |
| › Hierarchy › view (who reviews whom, levels, missing) | none | none | none | all | all | |
| › Hierarchy › Set CEO / CBO | none | none | none | all | all | |
| › Security › Two-factor default | none | none | none | all | all | |
| › Security › Recent changes | none | none | none | all | all | |
| Top bar › Switch User | none | none | none | none | all | |

Action types: Apply/submit: none. Approve/return: none. Override: Super Admin always has full access (cannot be
blocked). Delete: archives (users and roles), never removes.

## 7. Who sees what (data)
| Information | Person | Manager | EL | Admin | Super Admin |
|---|---|---|---|---|---|
| User record (name, email, employee ID, type, role, department, manager, EL) | own (Profile) | none here | none here | full | full |
| A person's effective access and where it comes from | own menu only | none | none | full | full |
| Roles and their modules | none | none | none | full | full |
| Hierarchy (who reviews whom) | own reviewers where shown | none here | none here | full | full |
| Two-factor setting | none | none | none | full | full |
| Change log | none | none | none | full | full |

- **Sensitive items:** passwords are never shown (only the temporary one, once, in the invitation email). Sign-in
  locations are in Admin › User Locations, not here.

## 8. Overrides
- The Super Admin role always has full access; its modules cannot be edited or blocked, so nobody can lock out the
  last admin.
- The last active Super Admin cannot be deactivated.
- A block for one person wins over their role and department; taking away View removes the whole module.

## 9. Rules and calculations
**What a person can open:**
`role access + access of every department they belong to or lead + their own grants − their own blocks`
(Super Admin: everything.)

*Worked example:* Ravi's role "Associate" gives PMS › Target & Goals (view, add). His department "Operations" adds
HRMS › Leave (view). Admin grants him Reports (view) and blocks Target & Goals › add.
Effective: Target & Goals (view), HRMS › Leave (view), Reports (view).

- An action implies View: ticking Add, Change or Remove also gives View.
- Blocking View removes every action of that module.
- **Two-factor for a person:** their own setting (on / off) if set, otherwise the company default.
- **Assessors:** see section 3.

## 10. Information we keep
| Thing | Fields (plain words) | Required? | Sensitive? | Owned by this module or another (see module map)? |
|---|---|---|---|---|
| User | name, email, employee ID, password (hashed), user type via role, second role, user role, department, reporting manager, EL, designation, level, band, joining date, appraisal cycle, variable cycle, new joiner and joining cycle, query team, two-factor, active, archived, invited at / by, must change password, photo | name, email, role, designation, level, band | password, email | Access & Org |
| Role | name, user type, description, modules and actions, active, archived | name | — | Access & Org |
| Department access | department, modules and actions | — | — | Access & Org |
| Personal grants and blocks | person, modules and actions | — | — | Access & Org |
| CEO / CBO | which Admin account reviews ELs | — | — | Access & Org |
| Change log | who, what (role, department, user, security), which, summary, when | all | — | Access & Org (audit, platform) |
| Two-factor default | on / off | yes | — | Platform settings |
| Sessions, sign-in events | — | — | — | Platform (used, not owned) |

## 11. Settings: everything the business may change
| Setting (plain words) | Today's value | Limits | Who changes it | Needs a second approver? | Applies now or next cycle? | Per-person exception allowed? |
|---|---|---|---|---|---|---|
| Two-factor sign-in default | set by Admin (on / off) | on / off | Admin | No | Now (next sign-in) | Yes (per person on / off) |
| CEO / CBO account | one Admin account | an active Admin | Admin | No | Now | No |
| Roles and their modules | per role | any modules in the catalog | Admin | No | Now | Yes (grants / blocks) |
| Department access | per department | any modules | Admin | No | Now | Yes |

**Lookup lists:** user types (8), user roles (CEO, CBO, Finance Head, HR Manager), the module catalog (every menu and
page, with view / add / change / remove), appraisal cycles (April, October), variable cycles (Quarterly, Half yearly,
Annual), query teams (HR, L&D).
**Message texts:** the invitation email.

## 12. Connections to other modules
| Other module | This module **takes** from it | This module **gives** to it | When (event or on request) |
|---|---|---|---|
| Platform | sessions, settings, audit | — | on request |
| Every module | — | can this person open X / do Y | on every request |
| PMS, Appraisal, Variable Pay, EPA | — | team of a person, assessors 1 and 2, user type, cycles | on request |
| My Space | — | team today, manager, photo | on request |
| Department Management | departments, their EL and FL | — | on request |
| HRMS | — | reporting manager (leave approver) | on request |

- **If this module changes:** a role, department access or grant changes what people see at their next page load or
  sign-in. A manager or EL change moves the person's reviews to the new assessors at once (open reviews included).
  Deactivating a user ends their sign-in.
- **If another module changes:** a new department in Department Management appears here for department access; nothing
  else.

## 13. Dates, periods and windows
Not applicable: changes take effect immediately. Joining date and cycles are kept here and used by Appraisal and
Variable Pay.

## 14. Notifications and reminders
| When | Who is told | In app / email | Text (no amounts) |
|---|---|---|---|
| Invitation sent | the invited person | email | "You're invited to People Hub", with the temporary password and the sign-in link |

## 15. Reports, overviews and exports
Users list with counts by user type and status; Hierarchy overview with people per level and "missing assessor";
Security tab with two-factor totals and recent changes. No exports.

## 16. Edge cases
- **Joins mid-period:** added with a joining date; cycles start from it.
- **Moves team or department:** edit manager / EL / department; effective immediately.
- **Leaves:** deactivate (cannot sign in); later archive. Records stay.
- **Approver absent or gone:** inactive assessors are skipped; the department's leaders stand in.
- **Last admin:** cannot be deactivated; Super Admin access cannot be reduced.
- **Two admins editing at once:** the last save wins; both changes are in the log.
- **Role in use:** cannot be removed until its people move to another role.

## 17. Screens
| Page | Who uses it | Contents and actions | Keep / change / drop from the old app |
|---|---|---|---|
| Access Management › Users | Admin | search, filter by type and status, select; Add user, Edit, Access, Activate / Deactivate, Invite, two-factor per person | Keep |
| › Roles | Admin | roles with user type, people count; New role, Edit (module matrix), Remove | Keep |
| › Department access | Admin | departments with member count; tick modules for the whole department | Keep |
| › Hierarchy | Admin | rules table, CEO / CBO picker, people by level with accessor 1 and 2, Missing filter | Keep |
| › Security | Admin | two-factor default, totals, recent changes | Keep |
| Top bar › Switch User | Super Admin | pick a user type, then a person; open the app as them | Keep |

## 18. Problems in the old module
To be filled in after talking to 2–3 users (an Admin, an EL, an employee).

## 19. Existing data to bring over
All current users, roles and their access, department access, personal grants and blocks, the CEO / CBO setting and
the two-factor setting. The change log from when it started.

## 20. Out of scope and open questions
- **Not in this module:** sign-in itself (Platform: sessions, codes, passwords), sign-in locations (Location module),
  departments and sub-departments (Department Management).
- **Questions, and who decides each:**
  - Should Admin and Super Admin stay two separate user types, or map exactly to Super EL and Super Admin? (JB / CEO)
  - Should access changes need a second approver? (JB)
  - Should a manager or EL see their team's access (read only)? (JB)
