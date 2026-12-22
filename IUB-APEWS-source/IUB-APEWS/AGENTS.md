# IUB APEWS project guide

IUB APEWS is a TanStack Start application for academic analytics and early warning. Netlify hosts the application and its API, supplies PostgreSQL, and authenticates users through Netlify Identity.

## Structure and conventions

- `src/routes/index.tsx` renders the academic workspace. `src/routes/api.academic.ts` exposes the protected account, record, and command APIs.
- `src/components/` contains the layout, overview, record forms, warning cases, and reports. Use the shared academic form metadata and UI components for consistency.
- `src/academic/catalog.ts` defines collection names, fields, and row labels. `analytics.ts` computes indicators, risk, and the logistic-regression experiment. `scope.ts` applies record-level access, and `demo.ts` generates deterministic fictional records.
- `src/server/workspace.ts` enforces authorization and mutation validation. Treat role switching in the sample as presentation only. Only the server-resolved role and assignments can authorize protected operations.
- `db/schema.ts` owns the PostgreSQL tables. Generate a new migration when changing the schema. Migrations in `netlify/database/migrations/` apply on Netlify deployment. The second migration defines analytical views, roster guard functions, and audit triggers.
- `public/` contains the printable report and presentation. The synthetic experiment snapshot lives in `docs/`.

## Academic data behavior

Terms and teaching assignments are stored on offerings. Attendance and marks refer to both the offering's learning activity and a student enrollment in that offering. Preserve that invariant on writes. User access links Identity IDs to app roles. Staff advisers and teachers share person records and use separate academic assignments.

Use a transaction for multi-record mutations. The API serializes concurrent writes and rechecks the role before writing. The transaction sets the actor for the audit trigger. The protected API returns a scoped snapshot for this semester-project dataset. Consider scoped database queries and pagination before expanding to campus-wide traffic.

Risk calculations and ML probability serve different purposes. Keep missing indicators distinct from zero. Active program rules take priority over global rules, while an absent model yields no probability. The model holds out a later closed semester and fits all preprocessing statistics using training records. Results from the same term and final-exam marks are excluded from predictor inputs. Keep the public dataset synthetic.

The platform-managed owner bootstrap uses the trusted Netlify team context. The trusted Identity metadata role `academic-admin` is the alternate bootstrap. Ordinary Identity users need app-level account links. Keep those checks on the server.

The template uses Node 24 and pnpm 10. The Netlify runtime handles deployment and applies database migrations. Vitest covers the pure academic logic and scope boundaries.
