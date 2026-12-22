-- =====================================================================
-- MediCare HMS | 02_tables.sql
-- CREATE TABLE definitions: primary keys, foreign keys (with ON DELETE
-- rules), NOT NULL and DEFAULT values.
-- Named CHECK and UNIQUE constraints are in 03_rules.sql.
-- =====================================================================

-- One row per person. auth_id links to Supabase Authentication
-- (passwords are stored hashed in auth.users, never in this table).
-- auth_id is NULL for sample records that have not signed up yet.
create table public.users (
  user_id     int generated always as identity primary key,
  auth_id     uuid references auth.users (id) on delete cascade,
  username    varchar(100) not null,
  email       varchar(100) not null,
  role        public.user_role not null default 'patient',
  created_at  timestamptz not null default now()
);

create table public.departments (
  department_id    int generated always as identity primary key,
  department_name  varchar(100) not null,
  description      text
);

create table public.specializations (
  specialization_id    int generated always as identity primary key,
  specialization_name  varchar(100) not null
);

create table public.admins (
  admin_id   int generated always as identity primary key,
  user_id    int not null references public.users (user_id) on delete cascade,
  full_name  varchar(100) not null,
  phone      varchar(20)
);

create table public.patients (
  patient_id     int generated always as identity primary key,
  user_id        int not null references public.users (user_id) on delete cascade,
  full_name      varchar(100) not null,
  gender         public.gender_type,
  date_of_birth  date,
  phone          varchar(20),
  address        text
);

-- supervisor_id is a self-reference: a doctor reports to a senior doctor
create table public.doctors (
  doctor_id          int generated always as identity primary key,
  user_id            int not null references public.users (user_id) on delete cascade,
  full_name          varchar(100) not null,
  phone              varchar(20),
  department_id      int not null references public.departments (department_id) on delete restrict,
  specialization_id  int not null references public.specializations (specialization_id) on delete restrict,
  supervisor_id      int references public.doctors (doctor_id) on delete set null,
  consultation_fee   numeric(10, 2) not null default 1000
);

create table public.appointments (
  appointment_id    int generated always as identity primary key,
  patient_id        int not null references public.patients (patient_id) on delete cascade,
  doctor_id         int not null references public.doctors (doctor_id) on delete cascade,
  appointment_date  date not null,
  appointment_time  time not null,
  status            public.appointment_status not null default 'Scheduled',
  reason            text,
  created_at        timestamptz not null default now()
);

create table public.prescriptions (
  prescription_id     int generated always as identity primary key,
  patient_id          int not null references public.patients (patient_id) on delete cascade,
  doctor_id           int not null references public.doctors (doctor_id) on delete cascade,
  appointment_id      int references public.appointments (appointment_id) on delete set null,
  prescription_date   date not null default current_date,
  medication_details  text not null,
  instructions        text
);

-- appointment_id is NULL for walk-in charges (lab tests, etc.)
create table public.payments (
  payment_id      int generated always as identity primary key,
  patient_id      int not null references public.patients (patient_id) on delete cascade,
  appointment_id  int references public.appointments (appointment_id) on delete set null,
  amount          numeric(10, 2) not null,
  payment_date    date not null default current_date,
  payment_method  public.payment_method,
  payment_status  public.payment_status not null default 'Pending',
  description     varchar(150)
);

-- Internal activity log, filled by triggers in 05_logic.sql
create table audit.activity_log (
  log_id      bigint generated always as identity primary key,
  table_name  text not null,
  action      text not null,
  record_id   int  not null,
  changed_by  uuid default auth.uid(),
  old_data    jsonb,
  new_data    jsonb,
  changed_at  timestamptz not null default now()
);
