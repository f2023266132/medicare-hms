# MediCare – Hospital Management System

A web-based Hospital Management System (MVP) built with **React.js**, **Supabase** (PostgreSQL + Authentication), **GitHub** and **Vercel**.

## Modules

| Module | Who uses it | What it does |
|---|---|---|
| Registration & Login | Everyone | Supabase Authentication (email + password) |
| Role-based dashboards | Admin / Doctor / Patient | Each role sees its own menu and overview |
| Patient management | Admin, Patient | Search, view, edit, delete patients; patients edit their own profile |
| Doctor management | Admin | Add doctors, set department, specialization and fee |
| Department management | Admin | Add / edit / delete departments and specializations |
| Doctor search | Patient | Filter doctors by name, department, specialization |
| Appointment booking | Patient, Admin | Pick doctor, date and a free 30-minute slot (09:00–16:30) |
| Appointment management | All | Cancel, reschedule, update status (Scheduled / Completed / Cancelled / No-Show) |
| Prescriptions | Doctor (write), Patient (read), Admin | Medicines, dosage and instructions linked to an appointment |
| Payments | Admin (manage), Patient (view) | A pending payment is created automatically for each booking |
| Appointment history | All | Past and upcoming appointments with search and filters |

## Database

All SQL is in `/database` (files `01` to `06`, run in order). See **[DB_README.md](DB_README.md)** for the run order and how each requirement maps to a SQL file, a database object and an app page.

The admin **Reports** page runs SQL reports (FULL OUTER JOIN, HAVING, NOT EXISTS, CTE, recursive CTE, RETURNS TABLE function). Booking uses the `book_appointment` function through `supabase.rpc()`.

---

# Step-by-step deployment guide

You need 3 free accounts. Use the **same email** for all three if you can.

## STEP 1: Create the accounts

1. **GitHub**: go to https://github.com/signup and create an account. Verify your email.
2. **Supabase**: go to https://supabase.com and click **Start your project**, then choose **Continue with GitHub**.
3. **Vercel**: go to https://vercel.com/signup and choose **Continue with GitHub** (Hobby / free plan).

Signing in to Supabase and Vercel with GitHub keeps everything linked, which is what your instructor wants.

## STEP 2: Create the Supabase project and run the SQL

1. In Supabase, click **New project**.
   - Name: `medicare-hms`
   - Database password: create one and **save it somewhere**
   - Region: pick the closest one (for example *Mumbai* or *Singapore* for Pakistan)
   - Click **Create new project** and wait 1–2 minutes.
2. In the left menu, open **SQL Editor** and click **New query**.
3. Run the files in `database/` one at a time, in order (`01_schema.sql` → `06_seed.sql`): paste each into a new query and click **Run**. Rename each saved query to the file name.
4. Check it worked: open **Table Editor**. You should see the tables, with sample data from `06_seed.sql`.

### Auth settings (important)

6. Go to **Authentication → Sign In / Providers → Email**.
   - For testing, turn **OFF "Confirm email"** and save, so new accounts can log in straight away.
   - If you leave it ON, every new user must click the link in their email before logging in.

## STEP 3: Copy your Supabase keys (these become the environment variables)

1. In Supabase, click the **Connect** button at the top (or go to **Project Settings → API**).
2. Copy these two values into a notepad:
   - **Project URL** → looks like `https://abcdefghij.supabase.co`
   - **anon public** key (in newer projects it may be called the **Publishable key**, starting with `sb_publishable_`)

> Never use the **service_role** / **secret** key in the website. Only the anon / publishable key.

## STEP 4: Put the code on GitHub

### Option A: using the website (easiest, no software needed)

1. On GitHub, click **+ → New repository**.
   - Name: `medicare-hms`
   - Public or Private (either works)
   - Do **not** tick "Add a README"
   - Click **Create repository**.
2. On the new empty repository page, click **uploading an existing file**.
3. Unzip `medicare-hms.zip` on your computer. Open the `medicare` folder, select **everything inside it** (`src`, `public`, `supabase`, `index.html`, `package.json`, `vercel.json`, …) and drag it into the browser.
   - Do not upload a `node_modules` folder or a `.env` file if you have them.
   - Hidden files like `.gitignore` may not be selected; that is fine.
4. Click **Commit changes**.

### Option B: using Git on your computer

Install Git (https://git-scm.com) and Node.js 18+ (https://nodejs.org), then in a terminal inside the `medicare` folder:

```bash
git init
git add .
git commit -m "MediCare HMS - initial version"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/medicare-hms.git
git push -u origin main
```

Optional, to run it on your own computer first:

```bash
cp .env.example .env      # then paste your Supabase URL and anon key into .env
npm install
npm run dev               # opens at http://localhost:5173
```

## STEP 5: Import the GitHub repository into Vercel

1. Go to https://vercel.com/new (logged in with GitHub).
2. Under **Import Git Repository**, find `medicare-hms` and click **Import**.
   - If you don't see it, click **Adjust GitHub App Permissions** and give Vercel access to that repository.
3. Vercel detects **Vite** automatically. Leave Build Command (`npm run build`) and Output Directory (`dist`) as they are.
4. Open **Environment Variables** and add **two** variables:

   | Name (copy exactly) | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | your Project URL from Step 3 |
   | `VITE_SUPABASE_ANON_KEY` | your anon / publishable key from Step 3 |

5. Click **Deploy**. After about a minute you get a live link like `https://medicare-hms.vercel.app`.

> Added or changed an environment variable **after** deploying? Go to **Deployments**, click **⋯** on the latest one, then **Redeploy**. Variables only take effect on a new build.

## STEP 6: Tell Supabase your live website address

1. In Supabase, go to **Authentication → URL Configuration**.
2. **Site URL**: paste your Vercel link (for example `https://medicare-hms.vercel.app`).
3. **Redirect URLs**: click **Add URL** and add `https://medicare-hms.vercel.app/**`.
4. Save.

## STEP 7: Create your admin and a doctor

1. Open your live Vercel site, click **Create an account**, and register yourself. You start as a **patient**.
2. Register with the email `admin@medicare.demo` (from `06_seed.sql`). That account is the admin automatically.
3. You now see the **Admin** dashboard.
4. To add a doctor:
   - Register a second account on the website (use another email, e.g. `doctor1@yourmail.com`).
   - As admin, go to **Doctors → + Add doctor**, enter that email, name, department, specialization and fee, then **Save**.
   - Log in with the doctor account. It now shows the **Doctor** dashboard.
5. Register a third account as a normal patient and try booking an appointment.

## STEP 8: Check that auto-deploy works (GitHub → Vercel)

1. On GitHub, open `src/pages/Login.jsx`, click the ✏️ pencil icon, and change the text `Log in` in the `<h2>` to `Log in to MediCare`.
2. Click **Commit changes**.
3. Open Vercel → your project → **Deployments**. A new deployment starts automatically. After about a minute, refresh your live site and the change is there.

Every push to the `main` branch now redeploys the site automatically.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Site shows "Supabase is not connected" | Environment variables are missing or misspelled in Vercel. They must be exactly `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Then **Redeploy**. |
| "Database error saving new user" on sign-up | The SQL files were not run, or the phone number is invalid. Check all 6 files in `database/` ran without errors. |
| "Account setup incomplete" after login | The account was created **before** you ran the SQL. Delete the user in Supabase → Authentication → Users and register again. |
| "Email not confirmed" | Click the link in the confirmation email, or turn off **Confirm email** (Step 2.6). |
| Refreshing a page gives 404 on Vercel | Make sure `vercel.json` was uploaded to GitHub. |
| "You do not have permission to do that" | You are logged in with the wrong role for that action. |
| Admin dashboard still shows Patient | Register with `admin@medicare.demo` (the seeded admin), then log out and in again. |

## Project structure

```
medicare/
├── database/                 SQL files 01–06 (run in order in Supabase SQL Editor)
├── DB_README.md              SQL run order + requirement mapping
├── src/
│   ├── lib/                  Supabase client + helpers/validation
│   ├── context/              Login session and user role
│   ├── components/           Layout, tables, booking and prescription forms
│   └── pages/
│       ├── Login.jsx, Register.jsx
│       ├── patient/          Dashboard, Find Doctor, Appointments, Prescriptions, Payments, Profile
│       ├── doctor/           Dashboard, Appointments, Patients, Prescriptions
│       └── admin/            Dashboard, Departments, Doctors, Patients, Appointments, Payments
├── .env.example              Names of the environment variables
├── vercel.json               Makes page refresh work on Vercel
└── package.json
```
