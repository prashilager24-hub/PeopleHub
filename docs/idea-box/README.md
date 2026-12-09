# Idea Box: brief and code

- `idea-box-brief.md`: what the module does (the module brief).
- `code/`: a **copy** of the module's code as of 9 Dec 2026 (main `de1ca7e`), with the same paths as in the repo.
  The live code is still in `frontend/` and `nodejs-backend/`. This copy is for reading only and is not built or run.

## Only Idea Box
- `code/frontend/src/peoplehub/views/ideabox/`: every screen (My Ideas, All Ideas, the idea window, the activity log, the guide, files, animations)
- `code/nodejs-backend/src/modules/ideabox/`: server addresses, rules, notifications
- `code/nodejs-backend/src/database/migrations/` 067, 068, 069, 077 (+ `down/` undo scripts)

## Shared files (copied whole, only part of each is Idea Box)
| File | The Idea Box part |
|---|---|
| `frontend/src/peoplehub/nav.ts` | the Idea Box menu entries |
| `frontend/src/peoplehub/routes.tsx` | the `/hub/ideabox/...` routes |
| `frontend/src/components/files/FileViewer.tsx` | the in-place file viewer |
| `nodejs-backend/src/modules/access/catalog.ts` | `hubg_idea_box`, `hub_ideabox_my`, `hub_ideabox_all` |
| `nodejs-backend/src/modules/access/access.service.ts` | HR Operations default (All Ideas, read) |
