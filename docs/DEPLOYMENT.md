# Deploying for a class (Vercel + Neon)

This is the recommended free setup for a single class: the app runs on Vercel
and the database is a free Neon Postgres project.

## 1. Create the database (Neon)

1. Sign up at <https://neon.tech> and create a project.
2. Open the project's **Connection details** and copy two strings:
   - the **pooled** connection string (host contains `-pooler`)
   - the **direct** connection string (no `-pooler`)
3. Keep `sslmode=require` on both.

The pooled URL is used by the app at runtime. The direct URL is used only for
migrations and seeding from your computer.

## 2. Create migrations and load your roster (from your computer)

From the project directory:

```bash
npm install

export DATABASE_URL="postgresql://...direct.../student_grades?sslmode=require"
export ADMIN_PASSWORD="a-long-unique-password"
export SEED_DEMO_DATA=false

npm run db:migrate
npm run db:seed
```

Notes:

- `npm run db:migrate` applies every migration, including the one that makes
  new grades private (`DRAFT`) by default.
- `SEED_DEMO_DATA=false` prevents the sample student and demo grades from
  being created.
- `ADMIN_PASSWORD` sets the administrator password. If you omit it, the
  development default `Admin123!` is used.
- The seed imports `private-data/student-roster.csv`. It must look like:

  ```csv
  studentId,fullName
  STU-2026001,Mekdes Alem
  STU-2026002,Abebe Bikila
  ```

  This folder is git-ignored. New students get their student ID as a
  temporary password and must change it on first sign-in.
- Re-running the seed to add students does **not** reset existing students'
  passwords. Set `RESET_ROSTER_PASSWORDS=true` only if you intentionally want
  to reset the whole class back to student-ID passwords.

## 3. Deploy to Vercel

1. Push the repository to GitHub.
2. In Vercel, **Add New → Project** and import the repository.
3. Framework preset: **Next.js** (auto-detected). Leave build settings alone.
4. Add an environment variable:
   - `DATABASE_URL` = the Neon **pooled** connection string
5. Deploy.

`npm install` runs `prisma generate` automatically. Do **not** add a seed step
to the Vercel build command — seeding is a one-time action from your machine.

## 4. First sign-in and grade publication

1. Open `https://<your-app>.vercel.app/admin/login`.
2. Sign in with `admin` and the `ADMIN_PASSWORD` you set.
3. Go to **Import**, upload your grade CSV, validate it, and apply it.
4. Go to **Grades**, review the imported drafts, and publish them.
5. Students sign in at `/login` with their student ID and temporary password.

## 5. Changing the admin password later

There is no staff password screen yet. To change it:

```bash
export DATABASE_URL="postgresql://...direct.../student_grades?sslmode=require"
export ADMIN_PASSWORD="the-new-password"
npm run db:seed
```

This updates the `admin` password and refreshes roster names. It does not
reset student passwords unless `RESET_ROSTER_PASSWORDS=true`.

## Operational notes

- **Single institution:** the schema has university/campus fields, but tenant
  scoping is only enforced during CSV import. Do not share one deployment
  between unrelated institutions.
- **Rate limiting is per instance.** Vercel may run several serverless
  instances, so login/import throttling is best-effort, not a hard global
  lockout.
- **Neon free tier sleeps.** The first request after inactivity can be slower
  while the database wakes.
- **Backups:** use Neon branches or its restore feature. Do not keep the only
  copy of grades in the app.
- **Private data:** never commit `.env` or `private-data/`. They are ignored by
  `.gitignore`; keep it that way.
- **Secure cookies** are enabled automatically in production because the app
  runs with `NODE_ENV=production` on Vercel and is served over HTTPS.
