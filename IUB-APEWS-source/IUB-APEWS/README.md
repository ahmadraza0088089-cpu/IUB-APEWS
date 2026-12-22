# IUB Academic Performance & Early Warning System

IUB APEWS is a DBMS and Data Science semester project for academic monitoring, early risk identification, and advising follow-up. It serves as a decision-support layer alongside existing university systems.

The home page opens with synthetic data. Use the account menu to preview the administrator, teacher, advisor, or student role. The sample workspace supports navigation, filtering, model evaluation, and CSV export. Authorized users can open the live workspace to save academic records.

## Main workflows

- **Administration** manages faculties, departments, programs, staff, courses, semesters, teaching assignments, enrollment, advising assignments, account access, and configurable academic rules.
- **Teaching** records attendance by lecture and marks by assessment, with per-course rosters and published course results.
- **Advising** reviews explained warnings, assigns follow-ups, records counseling outcomes, and shares optional notes with students.
- **Student access** shows personal attendance, marks, course and semester results, risk indicators, alerts, and shared follow-up notes.
- **Reporting** supplies eight scope-filtered reports, CSV export, and a logistic-regression evaluation with a temporal holdout and confusion matrix.

## Technology and local development

The app uses React, TanStack Start, TypeScript, Chart.js, and Lucide icons. Netlify Functions run the API. Netlify Database provides PostgreSQL with Drizzle, and Netlify Identity handles authentication.

Use Node.js 24 and pnpm 10.

```sh
pnpm install
pnpm dev
```

Open the address shown by Vite to explore the read-only sample. For local database development in a linked Netlify checkout, run `netlify dev --port 8889` and apply the local migrations from a separate terminal while it is running.

```sh
env -u NETLIFY_DB_URL netlify db migrations apply
```

Live authentication requires Netlify Identity in a deployed or supported Netlify runtime. The private project also uses the project's Netlify access gate. Netlify applies the PostgreSQL migrations during deployment. The workspace uses the platform-provided database connection.

## Use the live workspace

1. Open the deployed site and choose **Open live workspace**. The designated Netlify project owner can choose **Open as project administrator**. A Netlify Identity account granted the `academic-admin` role can also bootstrap app access.
2. Populate catalog and enrollment records, or choose **Load sample data** in an empty workspace to load the fictional dataset into PostgreSQL.
3. Use **Administration → User access** to link an existing Identity account to the appropriate academic role. A student requires a student record. A teacher or advisor requires a staff record.
4. Assign course offerings to teachers and students to advisors. Use the course and enrollment pages to create rosters.
5. Use the Attendance and Assessments pages to enter roster records. Open **Early Warnings** and choose **Generate risk scores** for an active semester. Use **Interventions** to record and complete follow-ups.

Registration or invitation creates an identity, and academic access follows the administrator's app-level assignment. Accounts can be deactivated under User access. Real student information requires institutional authorization.

## Project materials

- [Final project report](public/project-report.html)
- [Viva presentation](public/presentation.html)
- [Synthetic experiment results](docs/synthetic-experiment.json)

Use **Reports & Analytics → Model evaluation** to reproduce the synthetic holdout experiment in the app. Its results describe fictional data. Use the final report for the relationship model, risk formula, model features, and evaluation limits.
