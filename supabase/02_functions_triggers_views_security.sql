-- =====================================================================
-- MediCare – Hospital Management System
-- FILE 2 of 3 : FUNCTIONS, TRIGGERS, VIEWS and ROW LEVEL SECURITY
-- Run AFTER 01_schema.sql (Supabase → SQL Editor → New query → RUN)
-- =====================================================================

-- =====================================================================
-- PART A. HELPER FUNCTIONS (who is the logged-in user?)
-- SECURITY DEFINER lets them read the tables without being blocked by
-- the security rules below (and avoids infinite policy loops).
-- =====================================================================
create or replace function public.my_role()
returns text language sql stable security definer set search_path = public as $$
  select role from public.users where auth_id = auth.uid();
$$;

create or replace function public.my_user_id()
returns int language sql stable security definer set search_path = public as $$
  select user_id from public.users where auth_id = auth.uid();
$$;

create or replace function public.my_patient_id()
returns int language sql stable security definer set search_path = public as $$
  select p.patient_id from public.patients p
  join public.users u on u.user_id = p.user_id
  where u.auth_id = auth.uid();
$$;

create or replace function public.my_doctor_id()
returns int language sql stable security definer set search_path = public as $$
  select d.doctor_id from public.doctors d
  join public.users u on u.user_id = d.user_id
  where u.auth_id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.users where auth_id = auth.uid()), false);
$$;

-- Returns the already-booked times of a doctor on a date (no patient data
-- is exposed), so the booking screen can grey out taken slots.
create or replace function public.get_booked_slots(p_doctor_id int, p_date date)
returns setof time language sql stable security definer set search_path = public as $$
  select appointment_time from public.appointments
  where doctor_id = p_doctor_id
    and appointment_date = p_date
    and status <> 'Cancelled';
$$;

-- =====================================================================
-- PART B. TRIGGERS
-- =====================================================================

-- B1. When someone signs up (Supabase Auth), create their USERS row and
--     their PATIENTS profile automatically. Everyone starts as 'patient';
--     an admin later turns a user into a doctor (see Doctors page).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_user_id int;
  v_name    text := coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''),
                             split_part(new.email, '@', 1));
begin
  insert into public.users (auth_id, username, email, role)
  values (new.id, v_name, new.email, 'patient')
  returning user_id into v_user_id;

  insert into public.patients (user_id, full_name, gender, date_of_birth, phone, address)
  values (
    v_user_id,
    v_name,
    nullif(new.raw_user_meta_data->>'gender', ''),
    nullif(new.raw_user_meta_data->>'date_of_birth', '')::date,
    nullif(new.raw_user_meta_data->>'phone', ''),
    nullif(new.raw_user_meta_data->>'address', '')
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- B2. Keep USERS.role in step with the DOCTORS / ADMINS tables.
create or replace function public.sync_role_from_profile()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.users
       set role = case when tg_table_name = 'admins' then 'admin' else 'doctor' end
     where user_id = new.user_id;
    -- staff no longer need the patient profile made at sign-up
    -- (kept if it already has appointments, to protect history)
    delete from public.patients p
     where p.user_id = new.user_id
       and not exists (select 1 from public.appointments a where a.patient_id = p.patient_id);
    return new;
  else -- DELETE
    update public.users set role = 'patient'
     where user_id = old.user_id
       and not exists (select 1 from public.admins  a where a.user_id = old.user_id and tg_table_name <> 'admins')
       and not exists (select 1 from public.doctors d where d.user_id = old.user_id and tg_table_name <> 'doctors');
    -- give them back a patient profile if they are a patient again
    insert into public.patients (user_id, full_name)
    select u.user_id, u.username from public.users u
     where u.user_id = old.user_id and u.role = 'patient'
    on conflict (user_id) do nothing;
    return old;
  end if;
end;
$$;

drop trigger if exists trg_doctor_role on public.doctors;
create trigger trg_doctor_role
  after insert or delete on public.doctors
  for each row execute function public.sync_role_from_profile();

drop trigger if exists trg_admin_role on public.admins;
create trigger trg_admin_role
  after insert or delete on public.admins
  for each row execute function public.sync_role_from_profile();

-- B3. Validate appointments before saving (no past dates, working hours,
--     30-minute slots).
create or replace function public.validate_appointment()
returns trigger language plpgsql as $$
begin
  if new.status = 'Scheduled'
     and (tg_op = 'INSERT'
          or new.appointment_date is distinct from old.appointment_date
          or new.appointment_time is distinct from old.appointment_time) then

    if new.appointment_date < current_date then
      raise exception 'Appointment date cannot be in the past';
    end if;

    if new.appointment_time < time '09:00' or new.appointment_time > time '16:30' then
      raise exception 'Appointments are only available between 09:00 and 16:30';
    end if;

    if extract(minute from new.appointment_time)::int not in (0, 30)
       or extract(second from new.appointment_time)::int <> 0 then
      raise exception 'Appointments must start on the hour or half hour';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_validate_appointment on public.appointments;
create trigger trg_validate_appointment
  before insert or update on public.appointments
  for each row execute function public.validate_appointment();

-- B4. When an appointment is booked, create a 'Pending' payment for the
--     doctor's consultation fee. When it is cancelled, cancel (or refund)
--     that payment.
create or replace function public.appointment_payment_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into public.payments (patient_id, appointment_id, amount, payment_status)
    select new.patient_id, new.appointment_id, d.consultation_fee, 'Pending'
      from public.doctors d where d.doctor_id = new.doctor_id;

  elsif new.status = 'Cancelled' and old.status <> 'Cancelled' then
    update public.payments
       set payment_status = case when payment_status = 'Paid' then 'Refunded' else 'Cancelled' end
     where appointment_id = new.appointment_id;

  elsif old.status = 'Cancelled' and new.status <> 'Cancelled' then
    update public.payments set payment_status = 'Pending'
     where appointment_id = new.appointment_id and payment_status = 'Cancelled';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_appointment_payment on public.appointments;
create trigger trg_appointment_payment
  after insert or update of status on public.appointments
  for each row execute function public.appointment_payment_sync();

-- B5. A prescription linked to an appointment always takes that
--     appointment's patient and doctor (keeps data consistent).
create or replace function public.fill_prescription()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_patient int;
  v_doctor  int;
begin
  if new.appointment_id is not null then
    select patient_id, doctor_id into v_patient, v_doctor
      from public.appointments where appointment_id = new.appointment_id;
    if not found then
      raise exception 'Appointment % does not exist', new.appointment_id;
    end if;
    new.patient_id := v_patient;
    new.doctor_id  := v_doctor;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_fill_prescription on public.prescriptions;
create trigger trg_fill_prescription
  before insert or update on public.prescriptions
  for each row execute function public.fill_prescription();

-- =====================================================================
-- PART C. VIEWS (joins, aggregates, subqueries)
-- security_invoker = true → each user only sees rows they are allowed to.
-- =====================================================================

-- C1. Full appointment details (JOIN of 6 tables)
create or replace view public.v_appointment_details
with (security_invoker = true) as
select a.appointment_id,
       a.appointment_date,
       a.appointment_time,
       a.status,
       a.reason,
       a.created_at,
       p.patient_id,
       p.full_name          as patient_name,
       p.phone              as patient_phone,
       d.doctor_id,
       d.full_name          as doctor_name,
       dep.department_name,
       s.specialization_name,
       pay.payment_id,
       pay.amount,
       pay.payment_status
  from public.appointments a
  join public.patients        p   on p.patient_id = a.patient_id
  join public.doctors         d   on d.doctor_id  = a.doctor_id
  join public.departments     dep on dep.department_id = d.department_id
  join public.specializations s   on s.specialization_id = d.specialization_id
  left join public.payments   pay on pay.appointment_id = a.appointment_id;

-- C2. Doctor directory used by "Find a Doctor"
create or replace view public.v_doctor_directory
with (security_invoker = true) as
select d.doctor_id,
       d.full_name,
       d.phone,
       d.consultation_fee,
       d.department_id,
       dep.department_name,
       d.specialization_id,
       s.specialization_name
  from public.doctors d
  join public.departments     dep on dep.department_id = d.department_id
  join public.specializations s   on s.specialization_id = d.specialization_id;

-- C3. Prescriptions with names
create or replace view public.v_prescription_details
with (security_invoker = true) as
select pr.prescription_id,
       pr.prescription_date,
       pr.medication_details,
       pr.instructions,
       pr.appointment_id,
       p.patient_id,
       p.full_name as patient_name,
       d.doctor_id,
       d.full_name as doctor_name
  from public.prescriptions pr
  join public.patients p on p.patient_id = pr.patient_id
  join public.doctors  d on d.doctor_id  = pr.doctor_id;

-- C4. Payments with names
create or replace view public.v_payment_details
with (security_invoker = true) as
select pay.payment_id,
       pay.amount,
       pay.payment_date,
       pay.payment_method,
       pay.payment_status,
       pay.appointment_id,
       p.patient_id,
       p.full_name   as patient_name,
       a.appointment_date,
       d.full_name   as doctor_name
  from public.payments pay
  join public.patients          p on p.patient_id     = pay.patient_id
  left join public.appointments a on a.appointment_id = pay.appointment_id
  left join public.doctors      d on d.doctor_id      = a.doctor_id;

-- C5. Hospital overview for the admin dashboard (aggregate subqueries)
create or replace view public.v_hospital_stats
with (security_invoker = true) as
select
  (select count(*) from public.patients)                                         as total_patients,
  (select count(*) from public.doctors)                                          as total_doctors,
  (select count(*) from public.departments)                                      as total_departments,
  (select count(*) from public.appointments
     where appointment_date = current_date and status <> 'Cancelled')            as today_appointments,
  (select count(*) from public.appointments
     where appointment_date >= current_date and status = 'Scheduled')            as upcoming_appointments,
  (select coalesce(sum(amount), 0) from public.payments where payment_status = 'Paid')    as total_revenue,
  (select coalesce(sum(amount), 0) from public.payments where payment_status = 'Pending') as pending_amount;

-- C6. Per-department summary (LEFT JOIN + GROUP BY + COUNT/SUM)
create or replace view public.v_department_summary
with (security_invoker = true) as
select dep.department_id,
       dep.department_name,
       count(distinct d.doctor_id)                                          as doctor_count,
       count(distinct a.appointment_id)                                     as appointment_count,
       count(distinct a.appointment_id) filter (where a.status = 'Completed') as completed_count
  from public.departments dep
  left join public.doctors      d on d.department_id = dep.department_id
  left join public.appointments a on a.doctor_id     = d.doctor_id
 group by dep.department_id, dep.department_name;

-- =====================================================================
-- PART D. ROW LEVEL SECURITY (who can see / change what)
-- =====================================================================
alter table public.users           enable row level security;
alter table public.departments     enable row level security;
alter table public.specializations enable row level security;
alter table public.admins          enable row level security;
alter table public.patients        enable row level security;
alter table public.doctors         enable row level security;
alter table public.appointments    enable row level security;
alter table public.prescriptions   enable row level security;
alter table public.payments        enable row level security;

-- Remove old policies so this file can be re-run safely
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy if exists %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- USERS
create policy users_select on public.users for select to authenticated
  using (auth_id = auth.uid() or public.is_admin());
create policy users_admin_update on public.users for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy users_admin_delete on public.users for delete to authenticated
  using (public.is_admin());

-- DEPARTMENTS & SPECIALIZATIONS: everyone logged in can read, admin manages
create policy dept_select on public.departments for select to authenticated using (true);
create policy dept_admin  on public.departments for all    to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy spec_select on public.specializations for select to authenticated using (true);
create policy spec_admin  on public.specializations for all    to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ADMINS
create policy admins_select on public.admins for select to authenticated
  using (user_id = public.my_user_id() or public.is_admin());
create policy admins_self_update on public.admins for update to authenticated
  using (user_id = public.my_user_id()) with check (user_id = public.my_user_id());
create policy admins_admin on public.admins for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- PATIENTS
create policy patients_select on public.patients for select to authenticated
  using (
    patient_id = public.my_patient_id()
    or public.is_admin()
    or exists (select 1 from public.appointments a
                where a.patient_id = patients.patient_id
                  and a.doctor_id  = public.my_doctor_id())
  );
create policy patients_self_update on public.patients for update to authenticated
  using (patient_id = public.my_patient_id()) with check (patient_id = public.my_patient_id());
create policy patients_admin on public.patients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- DOCTORS: everyone logged in can browse doctors
create policy doctors_select on public.doctors for select to authenticated using (true);
create policy doctors_self_update on public.doctors for update to authenticated
  using (doctor_id = public.my_doctor_id()) with check (doctor_id = public.my_doctor_id());
create policy doctors_admin on public.doctors for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- APPOINTMENTS
create policy appt_select on public.appointments for select to authenticated
  using (patient_id = public.my_patient_id()
         or doctor_id = public.my_doctor_id()
         or public.is_admin());
create policy appt_patient_insert on public.appointments for insert to authenticated
  with check (patient_id = public.my_patient_id() and status = 'Scheduled');
create policy appt_patient_update on public.appointments for update to authenticated
  using (patient_id = public.my_patient_id())
  with check (patient_id = public.my_patient_id() and status in ('Scheduled', 'Cancelled'));
create policy appt_doctor_update on public.appointments for update to authenticated
  using (doctor_id = public.my_doctor_id()) with check (doctor_id = public.my_doctor_id());
create policy appt_admin on public.appointments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- PRESCRIPTIONS
create policy rx_select on public.prescriptions for select to authenticated
  using (patient_id = public.my_patient_id()
         or doctor_id = public.my_doctor_id()
         or public.is_admin());
create policy rx_doctor on public.prescriptions for all to authenticated
  using (doctor_id = public.my_doctor_id()) with check (doctor_id = public.my_doctor_id());
create policy rx_admin on public.prescriptions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- PAYMENTS
create policy pay_select on public.payments for select to authenticated
  using (patient_id = public.my_patient_id() or public.is_admin());
create policy pay_admin on public.payments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Make sure the API roles can use tables, views and functions
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
