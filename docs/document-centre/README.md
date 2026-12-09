# Document Centre: brief and code

- `document-centre-brief.md`: what the module does (the module brief).
- `code/`: a **copy** of the module's code as of 9 Dec 2026 (main `de1ca7e`), with the same paths as in the repo.
  The live code is still in `frontend/` and `nodejs-backend/`. This copy is for reading only and is not built or run.
- The signed copy is switched off by `SIGNED_COPY = false` in `documents/types.ts` and `documents.service.ts`.

## Only Document Centre
- `code/frontend/src/peoplehub/views/hrms/documents/`: the three pages, every window, table parts, filters
- `code/frontend/src/peoplehub/views/hrms/Documents.tsx`: old link redirect
- `code/frontend/src/components/layout/DocAckGate.tsx`: the sign-in acknowledgement and request reminder
- `code/nodejs-backend/src/modules/hrms/documents.service.ts`: rules, files, notifications, reminders
- `code/nodejs-backend/src/database/migrations/` 045, 070–074, 076, 078–081 (+ `down/` undo scripts)

## Shared files (copied whole, only part of each is Document Centre)
| File | The Document Centre part |
|---|---|
| `nodejs-backend/src/modules/hrms/hrms.routes.ts` | "Files" and "Document Centre" sections |
| `nodejs-backend/src/modules/hrms/hrms.common.ts` | helpers (notify, names, dates, viewer) |
| `nodejs-backend/src/jobs/hrmsJobs.ts` | the 09:30 acknowledgement reminder |
| `nodejs-backend/src/modules/profile/details.service.ts` | `getDocuments` (profile documents) |
| `nodejs-backend/src/modules/masterlog/masterLog.service.ts`, `middlewares/masterLog.ts` | Master Log labels and recording |
| `nodejs-backend/src/modules/access/catalog.ts`, `access.service.ts` | the three access ids and HR Operations defaults |
| `frontend/src/peoplehub/views/hrms/common.tsx` | file upload, view and download helpers |
| `frontend/src/components/files/FileViewer.tsx` | the in-place file viewer |
| `frontend/src/peoplehub/views/hrms/Onboarding.tsx` | Document Collection (joining documents) |
| `frontend/src/components/profile/DocumentsCard.tsx` | profile documents card |
| `frontend/src/peoplehub/nav.ts`, `routes.tsx` | menu entries and routes |
