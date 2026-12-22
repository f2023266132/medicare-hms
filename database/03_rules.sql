-- =====================================================================
-- MediCare HMS | 03_rules.sql
-- Named CHECK and UNIQUE constraints (each rule defined once).
-- =====================================================================

-- USERS
alter table public.users
  add constraint uq_users_email        unique (email),
  add constraint uq_users_auth_id      unique (auth_id),
  add constraint chk_users_email_format check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$');

-- DEPARTMENTS / SPECIALIZATIONS
alter table public.departments
  add constraint uq_departments_name     unique (department_name),
  add constraint chk_departments_name    check (length(trim(department_name)) >= 2);

alter table public.specializations
  add constraint uq_specializations_name  unique (specialization_name),
  add constraint chk_specializations_name check (length(trim(specialization_name)) >= 2);

-- ADMINS: one admin profile per user
alter table public.admins
  add constraint uq_admins_user_id unique (user_id);

-- PATIENTS
alter table public.patients
  add constraint uq_patients_user_id       unique (user_id),
  add constraint chk_patients_name         check (length(trim(full_name)) >= 2),
  add constraint chk_patients_dob_past     check (date_of_birth <= current_date),
  add constraint chk_patients_phone_format check (phone ~ '^[0-9+\- ]{7,20}$');

-- DOCTORS
alter table public.doctors
  add constraint uq_doctors_user_id       unique (user_id),
  add constraint chk_doctors_name         check (length(trim(full_name)) >= 2),
  add constraint chk_doctors_phone_format check (phone ~ '^[0-9+\- ]{7,20}$'),
  add constraint chk_doctors_fee_positive check (consultation_fee > 0),
  add constraint chk_doctors_not_own_supervisor check (supervisor_id <> doctor_id);

-- APPOINTMENTS: 30-minute slots between 09:00 and 16:30
alter table public.appointments
  add constraint chk_appointments_working_hours
    check (appointment_time between time '09:00' and time '16:30'),
  add constraint chk_appointments_half_hour_slot
    check (extract(minute from appointment_time) in (0, 30)
           and extract(second from appointment_time) = 0);

-- No double booking: a slot is unique while the appointment is not cancelled
create unique index uq_appointments_doctor_slot
  on public.appointments (doctor_id, appointment_date, appointment_time)
  where status <> 'Cancelled';

create unique index uq_appointments_patient_slot
  on public.appointments (patient_id, appointment_date, appointment_time)
  where status <> 'Cancelled';

-- PRESCRIPTIONS
alter table public.prescriptions
  add constraint chk_prescriptions_medication check (length(trim(medication_details)) > 0);

-- PAYMENTS: one payment per appointment, amount must be positive
alter table public.payments
  add constraint uq_payments_appointment_id  unique (appointment_id),
  add constraint chk_payments_amount_positive check (amount > 0),
  add constraint chk_payments_paid_has_method
    check (payment_status <> 'Paid' or payment_method is not null);
