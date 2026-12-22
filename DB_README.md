# MediCare HMS: Database README

PostgreSQL database (Supabase) for the MediCare Hospital Management System.
Live app: React on Vercel, connected through `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.

## SQL run order

Run the files in `/database` from top to bottom on a fresh database (Supabase → SQL Editor). Each file is also saved there as a saved query with the same name.

| # | File | Contents |
|---|---|---|
| 1 | `01_schema.sql` | Custom schema `audit`; ENUM types `user_role`, `gender_type`, `appointment_status`, `payment_status`, `payment_method` |
| 2 | `02_tables.sql` | 10 tables with PRIMARY KEY, FOREIGN KEY (ON DELETE CASCADE / RESTRICT / SET NULL), NOT NULL, DEFAULT |
| 3 | `03_rules.sql` | Named CHECK and UNIQUE constraints, plus partial unique indexes that stop double booking |
| 4 | `04_queries_views.sql` | 11 views: joins, subqueries, CTEs, reports |
| 5 | `05_logic.sql` | PL/pgSQL functions, RPC actions, triggers, Row Level Security |
| 6 | `06_seed.sql` | Sample data for testing only (dates relative to today) |

**Schemas:** app-facing tables, views and RPC functions are in `public`. The internal activity log is in `audit` (`audit.activity_log`, filled by triggers, not exposed to the API).

## Requirement mapping

### 1. Schema & constraints

| Requirement | SQL file | Database object | App page / button |
|---|---|---|---|
| PRIMARY KEY | `02_tables.sql` | identity `*_id` column on every table | all pages |
| FOREIGN KEY + ON DELETE | `02_tables.sql` | `doctors.department_id` RESTRICT, `appointments.patient_id` CASCADE, `doctors.supervisor_id` / `payments.appointment_id` SET NULL | Admin → Departments → Delete (blocked while doctors exist) |
| NOT NULL, DEFAULT | `02_tables.sql` | e.g. `appointments.status` default `'Scheduled'`, `payments.payment_date` default `current_date` | Book appointment |
| ENUM (valid status values) | `01_schema.sql` | `appointment_status`, `payment_status`, `payment_method`, `gender_type`, `user_role` | status dropdowns (Doctor / Admin → Appointments, Payments) |
| UNIQUE | `03_rules.sql` | `uq_users_email`, `uq_departments_name`, `uq_payments_appointment_id`, `uq_appointments_doctor_slot` (partial) | Admin → Departments → Add (duplicate name); booked slots are greyed out |
| CHECK | `03_rules.sql` | `chk_doctors_fee_positive`, `chk_payments_amount_positive`, `chk_appointments_working_hours`, `chk_appointments_half_hour_slot`, `chk_patients_phone_format`, `chk_patients_dob_past`, `chk_payments_paid_has_method`, `chk_doctors_not_own_supervisor` | Register form, Admin → Doctors / Payments forms |

### 2. Advanced joins (Reports / Listings)

| Requirement | SQL file | Database object | App page |
|---|---|---|---|
| INNER JOIN | `04_queries_views.sql` | `v_appointment_details` (5 tables) | Appointments pages (all roles) |
| LEFT JOIN | `04_queries_views.sql` | `v_payment_details`, `v_department_summary` | Payments pages, Admin → Dashboard |
| SELF JOIN | `04_queries_views.sql` | `v_doctor_directory` (doctor → supervising doctor) | Admin → Doctors ("Reports to" column) |
| GROUP BY + HAVING | `04_queries_views.sql` | `v_returning_patients` (HAVING count ≥ 2) | Admin → Reports → Returning patients |
| COALESCE | `04_queries_views.sql` | `v_billing_reconciliation`, `v_appointment_details`, `v_doctor_directory`, `v_monthly_revenue` | Admin → Reports |
| FULL OUTER JOIN | `04_queries_views.sql` | `v_billing_reconciliation` (appointments ⟷ payments) | Admin → Reports → Billing reconciliation ("Show matched rows" filter runs in SQL) |

### 3. Subqueries, CTEs & views

| Requirement | SQL file | Database object | App page |
|---|---|---|---|
| Correlated subquery (NOT EXISTS) | `04_queries_views.sql` | `v_unpaid_completed_visits` | Admin → Reports → Completed visits not yet paid |
| Regular CTE (WITH) | `04_queries_views.sql` | `v_monthly_revenue` (CTE + running total) | Admin → Reports → Monthly revenue |
| Recursive CTE (WITH RECURSIVE) | `04_queries_views.sql` | `v_doctor_hierarchy` | Admin → Reports → Doctor reporting lines |
| Views shown on the dashboard | `04_queries_views.sql` | `v_hospital_stats`, `v_department_summary` | Admin → Dashboard (stat cards, departments table) |

### 4. Functions & RPC

| Requirement | SQL file | Database object | App page / button |
|---|---|---|---|
| Scalar PL/pgSQL function | `05_logic.sql` | `calculate_appointment_fee(doctor, patient)`: follow-up and senior discounts | Find a Doctor → Book appointment (fee box), via `supabase.rpc()` |
| Table-valued function (RETURNS TABLE) | `05_logic.sql` | `get_department_revenue(from, to)` | Admin → Reports → Department performance (date range) |
| Table-valued function (RETURNS TABLE) | `05_logic.sql` | `get_available_slots(doctor, date)` | Book appointment → time slots |
| Multi-step app action (RPC) | `05_logic.sql` | `book_appointment(...)`: checks patient, doctor, date and slot, calculates the fee, inserts the appointment and its pending payment in one transaction | Find a Doctor → **Confirm booking**; Admin → Appointments → **Book for a patient** |

### Triggers and security (`05_logic.sql`)

| Object | What it does |
|---|---|
| `on_auth_user_created` | New sign-up creates a `users` + `patients` row (or links to an existing record with the same email) |
| `trg_doctors_sync_role`, `trg_admins_sync_role` | Keep `users.role` in step with the doctors / admins tables |
| `trg_appointments_validate_date` | No booking or rescheduling into the past |
| `trg_appointments_sync_payment` | Cancelling an appointment cancels or refunds its payment |
| `trg_prescriptions_fill` | A prescription takes the patient and doctor of its appointment |
| `trg_*_audit` → `audit.log_change()` | Writes every change to `audit.activity_log` |
| Row Level Security policies | Patients see only their own data, doctors only their patients, admins everything |

## Sample logins (from `06_seed.sql`)

Sample people have no password. Register on the live site with one of these emails and the login is linked to that record:

| Email | Role |
|---|---|
| `admin@medicare.demo` | Admin |
| `sara.malik@medicare.demo` | Doctor (Cardiology, head of unit) |
| `ali.raza@medicare.demo` | Patient (3 completed visits, senior discount) |

Passwords are stored (hashed) by Supabase Authentication in `auth.users`, never in the app tables.
