-- =====================================================================
-- MediCare – Hospital Management System
-- FILE 1 of 3 : SCHEMA (tables, constraints, indexes)
-- Run this in Supabase → SQL Editor → New query → paste → RUN
-- =====================================================================
-- Passwords are NOT stored in our tables. Supabase Authentication keeps
-- them (hashed) in auth.users. Our USERS table links to it via auth_id.
-- =====================================================================

-- ---------- USERS (one row per login account) ----------
create table if not exists public.users (
  user_id     serial primary key,
  auth_id     uuid not null unique references auth.users(id) on delete cascade,
  username    varchar(100) not null,
  email       varchar(100) not null unique,
  role        varchar(20)  not null default 'patient'
              check (role in ('admin', 'doctor', 'patient')),
  created_at  timestamp    not null default now()
);

-- ---------- DEPARTMENTS ----------
create table if not exists public.departments (
  department_id    serial primary key,
  department_name  varchar(100) not null unique,
  description      text
);

-- ---------- SPECIALIZATIONS ----------
create table if not exists public.specializations (
  specialization_id    serial primary key,
  specialization_name  varchar(100) not null unique
);

-- ---------- ADMINS ----------
create table if not exists public.admins (
  admin_id   serial primary key,
  user_id    int not null unique references public.users(user_id) on delete cascade,
  full_name  varchar(100) not null,
  phone      varchar(20)
);

-- ---------- PATIENTS ----------
create table if not exists public.patients (
  patient_id     serial primary key,
  user_id        int not null unique references public.users(user_id) on delete cascade,
  full_name      varchar(100) not null check (length(trim(full_name)) >= 2),
  gender         varchar(20) check (gender in ('Male', 'Female', 'Other')),
  date_of_birth  date check (date_of_birth <= current_date),
  phone          varchar(20) check (phone ~ '^[0-9+\- ]{7,20}$'),
  address        text
);

-- ---------- DOCTORS ----------
create table if not exists public.doctors (
  doctor_id          serial primary key,
  user_id            int not null unique references public.users(user_id) on delete cascade,
  full_name          varchar(100) not null check (length(trim(full_name)) >= 2),
  phone              varchar(20) check (phone ~ '^[0-9+\- ]{7,20}$'),
  department_id      int not null references public.departments(department_id) on delete restrict,
  specialization_id  int not null references public.specializations(specialization_id) on delete restrict,
  consultation_fee   decimal(10,2) not null default 1000 check (consultation_fee >= 0)
);

-- ---------- APPOINTMENTS ----------
create table if not exists public.appointments (
  appointment_id    serial primary key,
  patient_id        int not null references public.patients(patient_id) on delete cascade,
  doctor_id         int not null references public.doctors(doctor_id) on delete cascade,
  appointment_date  date not null,
  appointment_time  time not null,
  status            varchar(30) not null default 'Scheduled'
                    check (status in ('Scheduled', 'Completed', 'Cancelled', 'No-Show')),
  reason            text,
  created_at        timestamp not null default now()
);

-- A doctor cannot have two active appointments in the same slot
create unique index if not exists uq_doctor_slot
  on public.appointments (doctor_id, appointment_date, appointment_time)
  where status <> 'Cancelled';

-- A patient cannot be in two places at the same time
create unique index if not exists uq_patient_slot
  on public.appointments (patient_id, appointment_date, appointment_time)
  where status <> 'Cancelled';

-- ---------- PRESCRIPTIONS ----------
create table if not exists public.prescriptions (
  prescription_id     serial primary key,
  patient_id          int not null references public.patients(patient_id) on delete cascade,
  doctor_id           int not null references public.doctors(doctor_id) on delete cascade,
  appointment_id      int references public.appointments(appointment_id) on delete set null,
  prescription_date   date not null default current_date,
  medication_details  text not null check (length(trim(medication_details)) > 0),
  instructions        text
);

-- ---------- PAYMENTS ----------
create table if not exists public.payments (
  payment_id      serial primary key,
  patient_id      int not null references public.patients(patient_id) on delete cascade,
  appointment_id  int unique references public.appointments(appointment_id) on delete set null,
  amount          decimal(10,2) not null check (amount >= 0),
  payment_date    date not null default current_date,
  payment_method  varchar(50) check (payment_method in ('Cash', 'Card', 'Bank Transfer', 'Online')),
  payment_status  varchar(30) not null default 'Pending'
                  check (payment_status in ('Pending', 'Paid', 'Refunded', 'Cancelled'))
);

-- ---------- Helpful indexes for searching / joins ----------
create index if not exists idx_doctors_department     on public.doctors(department_id);
create index if not exists idx_doctors_specialization on public.doctors(specialization_id);
create index if not exists idx_appointments_patient   on public.appointments(patient_id);
create index if not exists idx_appointments_doctor    on public.appointments(doctor_id, appointment_date);
create index if not exists idx_prescriptions_patient  on public.prescriptions(patient_id);
create index if not exists idx_payments_patient       on public.payments(patient_id);

-- ---------- Starter data ----------
insert into public.departments (department_name, description) values
  ('Cardiology',       'Heart and blood vessel care'),
  ('Neurology',        'Brain and nervous system'),
  ('Orthopedics',      'Bones, joints and muscles'),
  ('Pediatrics',       'Care for infants and children'),
  ('General Medicine', 'General check-ups and common illnesses'),
  ('Dermatology',      'Skin, hair and nails')
on conflict (department_name) do nothing;

insert into public.specializations (specialization_name) values
  ('Cardiologist'), ('Neurologist'), ('Orthopedic Surgeon'),
  ('Pediatrician'), ('General Physician'), ('Dermatologist')
on conflict (specialization_name) do nothing;
