# EduAdmin-backend

To start the BE, just run this on the backend folder: 
`npm run dev`

Set `DATABASE_URL` in `backend/.env` for Prisma queries and migrations.
`DIRECT_DB_URL` is optional and overrides the runtime connection when set.

Ensure you are on nvm v22.12.0

You can do that by running: 
`nvm use`

## Apply existing database migrations

From `backend`, run `npm run prisma-migrate` to apply pending migrations to the
database configured by `DATABASE_URL`. This runs `prisma migrate deploy`, which
uses the existing migration files without creating a shadow database.

The account migrations require a Supabase database with its existing `auth`
schema and database-owner privileges. A plain PostgreSQL database does not
provide those Supabase dependencies.

If `migrate dev` fails with `schema "auth" does not exist` in the shadow database
while you are applying existing migrations, use `npm run prisma-migrate` instead.
Creating new migrations with `migrate dev` is a separate workflow that requires
a shadow database prepared with the Supabase Auth dependencies.

## Build and TypeScript checks

Run `npm run build` from `backend` to regenerate the Prisma client and check
and compile the Fastify backend and scripts into `dist`. Run `npm start` to
serve the compiled backend from `dist/src/app.js`.

Run `npm run typecheck` to check the entire Node TypeScript project without
emitting files. Run `npm test` to build and run the reminder tests against the
compiled JavaScript.

Relative imports in backend TypeScript files use `.js`, matching the files
that Node and Vercel execute after compilation. TypeScript resolves these
imports to their `.ts` sources during development. The Prisma client generator
also uses `.js` imports.

Supabase Edge Functions run under Deno and are excluded from the Node TypeScript
project. Check them separately with
`deno check supabase/functions/manage-employee-account/index.ts`.

The reminder schema matches the existing
`20261011000000_sms_reminder_tracking` migration. Apply it with
`npm run prisma-migrate` before using reminder tracking. Ordinary template
listing, previews, creation, updates, and sending select only their existing
columns and do not require reminder tracking to be deployed.

## Deploy the Fastify backend to Vercel

Create a separate Vercel project for the backend with Root Directory `backend`
and the Fastify framework preset. Use `npm run build` as the Build Command and
leave the Output Directory override unset. Vercel runs the recognized
`src/app.ts` entry point; it does not use `npm start` to run a persistent server.

The install hook generates the Prisma client, and the build regenerates it
before compiling. Configure `DATABASE_URL`, `TWILIO_ACCOUNT_SID`,
`TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER` in the Vercel backend project's
environment settings. Keep `SMS_MOCK_SEND` disabled in production. Apply pending
database migrations separately with `npm run prisma-migrate`.

The root URL returns `{"status":"ok"}` as a startup check without querying the
database or sending an SMS. Production and Vercel use JSON logging rather than
the development `pino-pretty` transport.

After changing environment variables or startup code, redeploy the backend.
For `FUNCTION_INVOCATION_FAILED`, inspect the first exception in Vercel's
runtime logs; the generic error page does not identify the cause.

Before exposing the SMS API publicly, add server-side authentication and role
checks to its routes. CORS is currently restricted to the local frontend; add
the deployed frontend origin in `src/app.ts` and set the frontend project's
`NEXT_PUBLIC_API_BASE_URL` to
`https://YOUR-BACKEND.vercel.app/api/v1/broadcast`.

## Deploy employee account management

The frontend invokes this Supabase Edge Function to create employee accounts
and reset their passwords. From the `backend` directory, link this project to
the same Supabase project configured in the frontend, then deploy:

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase functions deploy manage-employee-account
```

The function requires a valid signed-in admin and checks the trusted
`app_metadata.role` before using Supabase Auth Admin. Supabase provides the
service-role key in the Edge Function runtime. Keep it out of frontend
environment variables. The function is configured with JWT verification in
`supabase/config.toml`.

See [employee account setup](../frontend/docs/tutor-accounts.md) for the
database migrations, role configuration, and account workflow.

## Troubleshooting 
If you see the error: 
`Could not find the migration file at migration.sql. Please delete the directory or restore the migration file.`

- Navigate to your project's migration directory (usually prisma/migrations/).
- Find the specific folder that is missing the migration.sql file.
- Delete that entire folder (not just the contents).

If you are getting errors like: 
`The table `public.Student` does not exist in the current database.`
Run: 
`npm run prisma-migrate`
Then you can seed your sample data

## Reset Prisma database
`npx prisma migrate reset`

## Sample data

After setting `DATABASE_URL` and running the migrations, switch to Node 22.12
or later (`nvm use v22.12.0`) and create a realistic sample dataset with:

`npm run seed:sample`

The command is repeatable and identifies sample records by their sample emails
and stable IDs. It reuses existing subject offerings without changing their
prices or tutors. The shared `scripts/subject-fees-2026.ts` table supplies
prices for new offerings and lesson lengths for sample classes. To update
existing offering prices to the 2026 schedule, run `npm run seed:fees:2026`
explicitly.

It creates 100 students across Years 1–12, 120 parents, 10 tutors, 102 classes,
200 enrolments, attendance records, payments, and 2026 terms. The command
generates the Prisma client before it runs. Remove the sample dataset with
`npm run clean:sample`.

To add attendance examples to existing sample-only classes, preview the target
term first. The command uses `DATABASE_URL` and leaves existing records intact.

```bash
npm run seed:attendance-demo -- --year=2026 --term=4
npm run seed:attendance-demo -- --year=2026 --term=4 --apply
```

The second command adds three demo students per eligible class, with weekly
attendance examples. Classes containing non-sample students or lacking capacity
are skipped. Repeating the command preserves existing attendance.

## Generate term dates

Term 1 starts on 12 January 2026, then repeats every 52 weeks. Terms 1–4 are
10 weeks each, Term 5 is 8 weeks, and the terms run back-to-back. This keeps a
four-week break after Term 5 each year. Generate the dates from `backend` with:

`npm run terms:generate -- 2026`

This command prints dates for reference; it does not write to the database.
To create or update the database records for specific years, run
`npm run terms:sync -- 2026 2027` from `backend`.

## Automatic grade rollover

The production Vercel Cron calls `/api/v1/automation/grade-rollover` daily.
Set `CRON_SECRET` in the backend Vercel project's production environment. The
job uses Sydney calendar dates and begins on 13 December 2026 to process the
current Term 5 end date. School-grade promotions begin on Term 1's start date;
set `GRADE_ROLLOVER_START_DATE` only if the activation date needs to change.
Apply the `grade_rollover_runs` migration before deploying the job.
At the end of each term, the scheduler creates an active enrolment for each
eligible student in the next term. Science and Biology move up one grade at the
Term 4-to-Term 5 transition, then keep that grade through the rest of the school
year. Other subjects keep the same grade through Term 5 and move up one grade
at the Term 5-to-next-Term 1 transition. A class keeps its ID, tutor, time,
capacity, and students through a grade transition; the scheduler points it to
the matching next-grade offering. If no next-grade offering exists, it creates
one based on the previous offering and its price. Each enrolment stores the
grade it had for that term, so changing the class's current grade does not
change past enrolment grades.
Class-to-term records track each term a class has run; existing enrolments are
backfilled and future enrolments update this history automatically. Existing
target-term enrolments are left unchanged (and updated to the new grade for a
scheduled grade transition); missing enrolments are created for each active
source-term class. Grade 12
Science/Biology enrolments end after Term 4,
and the remaining Grade 12 enrolments end after Term 5. On Term 5's last day it
also marks Grade 12 students inactive and deactivates active Grade 12 class
times. Those classes can be reactivated or recreated manually for the next
cohort. Completed events are recorded so daily retries do not duplicate work.

To preview school-grade promotion without changing records, call the endpoint
with the cron bearer secret and a simulated Term 1 start date:

`curl -H "Authorization: Bearer $CRON_SECRET" "$BACKEND_URL/api/v1/automation/grade-rollover?dryRun=true&date=2027-01-11"`

Use `2026-12-13` to preview the current Term 5 end, which creates Term 1 2027
enrolments and archives Grade 12. Term-end previews for 2027 are
`2027-03-21` (Term 1), `2027-05-30` (Term 2),
`2027-08-08` (Term 3), `2027-10-17` (Term 4), and `2027-12-12` (Term 5).
Omit `dryRun=true` only for the scheduled production request; manual dates are
rejected for write requests. The dry run reports planned offerings, class
updates, class-term records, enrolments, Grade 12 exclusions, and records needing
review. It never writes enrolments, changes classes, or changes student grades.


## Owing SMS sent status

The owings table loads saved SMS templates and successful recipient submissions
from the backend. `OwingSmsSend` records are keyed by enrolment, term, template ID,
and recipient phone number. A new term starts with no sends. Renaming a template
does not lose its history. The checkmark means all current student/parent
recipients were accepted by the provider, not confirmed handset delivery.
Previously sent messages cannot be reconstructed because they were not recorded.

Apply the tracking migration with `npx prisma migrate deploy`, then restart
`npm run dev` to generate the current Prisma client.

### Try mock sending without sending an SMS

Set `SMS_MOCK_SEND=true` in `backend/.env` and restart the backend. Refresh Owings,
select an owing and a template, then click **Simulate send**. The UI displays a
mock-mode banner. The backend skips the provider send and saves the normal sent
history, so the checkmark survives a refresh. Template previews still read the
existing content from Twilio; no text message is submitted.

Set `SMS_MOCK_SEND=false` and restart to resume real sends. Mock checkmarks remain
saved and those recipients will be skipped for that template/enrolment/term, so
use sample enrolments. Mock mode is rejected when `NODE_ENV=production`.
