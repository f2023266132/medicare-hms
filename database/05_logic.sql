-- =====================================================================
-- MediCare HMS | 05_logic.sql
-- PL/pgSQL functions, RPC actions, triggers and access rules (RLS).
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. HELPERS: who is the logged-in user?
-- SECURITY DEFINER so they can be used inside RLS policies without
-- looping back into those policies.
-- ---------------------------------------------------------------------
create function public.my_user_id()
returns int
language sql stable security definer set search_path = public as $$
  select user_id from public.users where auth_id = auth.uid();
$$;

create function public.my_patient_id()
returns int
language sql stable security definer set search_path = public as $$
  select p.patient_id
    from public.patients p
    inner join public.users u on u.user_id = p.user_id
   where u.auth_id = auth.uid();
$$;

create function public.my_doctor_id()
returns int
language sql stable security definer set search_path = public as $$
  select d.doctor_id
    from public.doctors d
    inner join public.users u on u.user_id = d.user_id
   where u.auth_id = auth.uid();
$$;

create function public.is_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users
                  where auth_id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------------------
-- B. SCALAR PL/pgSQL FUNCTION
-- Consultation fee after discounts:
--   20% follow-up discount  (completed visit with same doctor in last 30 days)
--   10% senior discount     (patient aged 60 or more)
-- Used by: booking window (shows the fee) and book_appointment().
-- ---------------------------------------------------------------------
create function public.calculate_appointment_fee(p_doctor_id int, p_patient_id int)
returns numeric
language plpgsql stable as $$
declare
  v_fee       numeric;
  v_dob       date;
  v_discount  numeric := 0;
begin
  select consultation_fee into v_fee
    from public.doctors where doctor_id = p_doctor_id;
  if v_fee is null then
    raise exception 'Doctor % does not exist', p_doctor_id;
  end if;

  if exists (select 1 from public.appointments
              where doctor_id  = p_doctor_id
                and patient_id = p_patient_id
                and status     = 'Completed'
                and appointment_date >= current_date - 30) then
    v_discount := v_discount + 0.20;
  end if;

  select date_of_birth into v_dob
    from public.patients where patient_id = p_patient_id;
  if v_dob is not null and date_part('year', age(v_dob)) >= 60 then
    v_discount := v_discount + 0.10;
  end if;

  return round(v_fee * (1 - v_discount), 2);
end;
$$;

-- ---------------------------------------------------------------------
-- C. TABLE-VALUED PL/pgSQL FUNCTIONS (RETURNS TABLE)
-- ---------------------------------------------------------------------

-- Every 30-minute slot of a doctor's day and whether it is free.
-- No patient details are returned. Used by: booking window.
create function public.get_available_slots(p_doctor_id int, p_date date)
returns table (slot_time time, is_available boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
  select s.slot::time,
         not exists (select 1 from public.appointments a
                      where a.doctor_id        = p_doctor_id
                        and a.appointment_date = p_date
                        and a.appointment_time = s.slot::time
                        and a.status <> 'Cancelled')
    from generate_series(timestamp '2000-01-01 09:00',
                         timestamp '2000-01-01 16:30',
                         interval '30 minutes') as s(slot)
   order by 1;
end;
$$;

-- Department performance for a date range. Used by: Admin > Reports.
create function public.get_department_revenue(p_from date, p_to date)
returns table (department_name varchar, appointments bigint, completed bigint,
               cancelled bigint, revenue numeric, avg_bill numeric)
language plpgsql stable as $$
begin
  if p_from > p_to then
    raise exception 'Start date must be before end date';
  end if;

  return query
  select dep.department_name,
         count(a.appointment_id),
         count(a.appointment_id) filter (where a.status = 'Completed'),
         count(a.appointment_id) filter (where a.status = 'Cancelled'),
         coalesce(sum(pay.amount) filter (where pay.payment_status = 'Paid'), 0),
         coalesce(round(avg(pay.amount) filter (where pay.payment_status = 'Paid'), 2), 0)
    from public.departments dep
    left join public.doctors      d   on d.department_id    = dep.department_id
    left join public.appointments a   on a.doctor_id        = d.doctor_id
                                     and a.appointment_date between p_from and p_to
    left join public.payments     pay on pay.appointment_id = a.appointment_id
   group by dep.department_name
   order by 5 desc, 1;
end;
$$;

-- ---------------------------------------------------------------------
-- D. MULTI-STEP APP ACTION: book an appointment (called with supabase.rpc)
--   1. find the patient (self, or chosen patient when an admin books)
--   2. check the doctor and the date
--   3. lock the doctor's diary and check the slot is free
--   4. work out the fee with calculate_appointment_fee()
--   5. insert the appointment
--   6. insert its pending payment
--   7. return the booking summary
-- Runs as one transaction: if any step fails, nothing is saved.
-- ---------------------------------------------------------------------
create function public.book_appointment(p_doctor_id  int,
                                        p_date       date,
                                        p_time       time,
                                        p_reason     text default null,
                                        p_patient_id int  default null)
returns json
language plpgsql security definer set search_path = public as $$
declare
  v_patient_id     int;
  v_doctor_name    text;
  v_fee            numeric;
  v_full_fee       numeric;
  v_appointment_id int;
begin
  -- 1. patient
  if p_patient_id is not null and public.is_admin() then
    v_patient_id := p_patient_id;
  else
    v_patient_id := public.my_patient_id();
  end if;
  if v_patient_id is null then
    raise exception 'Only a logged-in patient (or an admin) can book appointments';
  end if;

  -- 2. doctor and date
  select full_name, consultation_fee into v_doctor_name, v_full_fee
    from public.doctors where doctor_id = p_doctor_id;
  if v_doctor_name is null then
    raise exception 'Doctor % does not exist', p_doctor_id;
  end if;
  if p_date < current_date then
    raise exception 'Appointment date cannot be in the past';
  end if;

  -- 3. slot check (advisory lock stops two people booking at once)
  perform pg_advisory_xact_lock(p_doctor_id);
  if exists (select 1 from public.appointments
              where doctor_id = p_doctor_id and appointment_date = p_date
                and appointment_time = p_time and status <> 'Cancelled') then
    raise exception 'That time slot is already booked';
  end if;
  if exists (select 1 from public.appointments
              where patient_id = v_patient_id and appointment_date = p_date
                and appointment_time = p_time and status <> 'Cancelled') then
    raise exception 'The patient already has an appointment at that time';
  end if;

  -- 4. fee
  v_fee := public.calculate_appointment_fee(p_doctor_id, v_patient_id);

  -- 5. appointment
  insert into public.appointments (patient_id, doctor_id, appointment_date, appointment_time, reason)
  values (v_patient_id, p_doctor_id, p_date, p_time, nullif(trim(p_reason), ''))
  returning appointment_id into v_appointment_id;

  -- 6. pending payment
  insert into public.payments (patient_id, appointment_id, amount, payment_status, description)
  values (v_patient_id, v_appointment_id, v_fee, 'Pending',
          case when v_fee < v_full_fee then 'Consultation fee (discounted)'
               else 'Consultation fee' end);

  -- 7. summary
  return json_build_object('appointment_id', v_appointment_id,
                           'doctor_name',    v_doctor_name,
                           'fee',            v_fee,
                           'full_fee',       v_full_fee);
end;
$$;

-- ---------------------------------------------------------------------
-- E. TRIGGERS
-- ---------------------------------------------------------------------

-- E1. Sign-up: create the USERS row and a PATIENTS profile. If an admin
--     already created a record with this email (sample data), the new
--     login is linked to it instead.
create function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_user_id int;
  v_name    text := coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
                             split_part(new.email, '@', 1));
begin
  update public.users set auth_id = new.id
   where lower(email) = lower(new.email) and auth_id is null
  returning user_id into v_user_id;

  if v_user_id is null then
    insert into public.users (auth_id, username, email)
    values (new.id, v_name, lower(new.email))
    returning user_id into v_user_id;

    insert into public.patients (user_id, full_name, gender, date_of_birth, phone, address)
    values (v_user_id, v_name,
            nullif(new.raw_user_meta_data ->> 'gender', '')::public.gender_type,
            nullif(new.raw_user_meta_data ->> 'date_of_birth', '')::date,
            nullif(new.raw_user_meta_data ->> 'phone', ''),
            nullif(new.raw_user_meta_data ->> 'address', ''));
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- E2. Keep users.role in step with the doctors / admins tables.
create function public.sync_role_from_profile()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.users
       set role = case when tg_table_name = 'admins' then 'admin' else 'doctor' end::public.user_role
     where user_id = new.user_id;
    -- staff no longer need the patient profile made at sign-up
    delete from public.patients p
     where p.user_id = new.user_id
       and not exists (select 1 from public.appointments a where a.patient_id = p.patient_id);
    return new;
  end if;

  update public.users set role = 'patient'
   where user_id = old.user_id
     and not exists (select 1 from public.admins  where user_id = old.user_id)
     and not exists (select 1 from public.doctors where user_id = old.user_id);
  insert into public.patients (user_id, full_name)
  select user_id, username from public.users
   where user_id = old.user_id and role = 'patient'
  on conflict (user_id) do nothing;
  return old;
end;
$$;

create trigger trg_doctors_sync_role
  after insert or delete on public.doctors
  for each row execute function public.sync_role_from_profile();

create trigger trg_admins_sync_role
  after insert or delete on public.admins
  for each row execute function public.sync_role_from_profile();

-- E3. No booking or rescheduling into the past.
create function public.validate_appointment_date()
returns trigger
language plpgsql as $$
begin
  if new.status = 'Scheduled'
     and (tg_op = 'INSERT'
          or new.appointment_date is distinct from old.appointment_date
          or new.appointment_time is distinct from old.appointment_time)
     and new.appointment_date < current_date then
    raise exception 'Appointment date cannot be in the past';
  end if;
  return new;
end;
$$;

create trigger trg_appointments_validate_date
  before insert or update on public.appointments
  for each row execute function public.validate_appointment_date();

-- E4. Cancelling an appointment cancels (or refunds) its payment.
create function public.sync_payment_with_status()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'Cancelled' and old.status <> 'Cancelled' then
    update public.payments
       set payment_status = case when payment_status = 'Paid'
                                 then 'Refunded' else 'Cancelled' end::public.payment_status
     where appointment_id = new.appointment_id;
  elsif old.status = 'Cancelled' and new.status <> 'Cancelled' then
    update public.payments set payment_status = 'Pending'
     where appointment_id = new.appointment_id and payment_status = 'Cancelled';
  end if;
  return new;
end;
$$;

create trigger trg_appointments_sync_payment
  after update of status on public.appointments
  for each row execute function public.sync_payment_with_status();

-- E5. A prescription takes the patient and doctor of its appointment.
create function public.fill_prescription_from_appointment()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.appointment_id is not null then
    select patient_id, doctor_id into new.patient_id, new.doctor_id
      from public.appointments where appointment_id = new.appointment_id;
    if not found then
      raise exception 'Appointment % does not exist', new.appointment_id;
    end if;
  end if;
  return new;
end;
$$;

create trigger trg_prescriptions_fill
  before insert or update on public.prescriptions
  for each row execute function public.fill_prescription_from_appointment();

-- E6. Activity log (audit schema) for appointments, payments, prescriptions.
create function audit.log_change()
returns trigger
language plpgsql security definer set search_path = public, audit as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
begin
  insert into audit.activity_log (table_name, action, record_id, old_data, new_data)
  values (tg_table_name, tg_op,
          (v_row ->> (tg_argv[0]))::int,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end;
$$;

create trigger trg_appointments_audit
  after insert or update or delete on public.appointments
  for each row execute function audit.log_change('appointment_id');

create trigger trg_payments_audit
  after insert or update or delete on public.payments
  for each row execute function audit.log_change('payment_id');

create trigger trg_prescriptions_audit
  after insert or update or delete on public.prescriptions
  for each row execute function audit.log_change('prescription_id');

-- ---------------------------------------------------------------------
-- F. ACCESS RULES (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.users           enable row level security;
alter table public.departments     enable row level security;
alter table public.specializations enable row level security;
alter table public.admins          enable row level security;
alter table public.patients        enable row level security;
alter table public.doctors         enable row level security;
alter table public.appointments    enable row level security;
alter table public.prescriptions   enable row level security;
alter table public.payments        enable row level security;
alter table audit.activity_log     enable row level security;

-- USERS: see yourself; admins see and manage everyone
create policy users_select on public.users for select to authenticated
  using (auth_id = auth.uid() or public.is_admin());
create policy users_admin_manage on public.users for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- DEPARTMENTS / SPECIALIZATIONS: everyone reads, admins manage
create policy departments_select on public.departments for select to authenticated using (true);
create policy departments_admin on public.departments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy specializations_select on public.specializations for select to authenticated using (true);
create policy specializations_admin on public.specializations for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ADMINS
create policy admins_select on public.admins for select to authenticated
  using (user_id = public.my_user_id() or public.is_admin());
create policy admins_admin on public.admins for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- PATIENTS: own profile; doctors see their own patients; admins all
create policy patients_select on public.patients for select to authenticated
  using (patient_id = public.my_patient_id()
         or public.is_admin()
         or exists (select 1 from public.appointments a
                     where a.patient_id = patients.patient_id
                       and a.doctor_id  = public.my_doctor_id()));
create policy patients_self_update on public.patients for update to authenticated
  using (patient_id = public.my_patient_id())
  with check (patient_id = public.my_patient_id());
create policy patients_admin on public.patients for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- DOCTORS: everyone can browse; doctor edits self; admins manage
create policy doctors_select on public.doctors for select to authenticated using (true);
create policy doctors_self_update on public.doctors for update to authenticated
  using (doctor_id = public.my_doctor_id())
  with check (doctor_id = public.my_doctor_id());
create policy doctors_admin on public.doctors for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- APPOINTMENTS: patients book through book_appointment(); they may only
-- reschedule or cancel their own; doctors update their own; admins all
create policy appointments_select on public.appointments for select to authenticated
  using (patient_id = public.my_patient_id()
         or doctor_id = public.my_doctor_id()
         or public.is_admin());
create policy appointments_patient_update on public.appointments for update to authenticated
  using (patient_id = public.my_patient_id())
  with check (patient_id = public.my_patient_id() and status in ('Scheduled', 'Cancelled'));
create policy appointments_doctor_update on public.appointments for update to authenticated
  using (doctor_id = public.my_doctor_id())
  with check (doctor_id = public.my_doctor_id());
create policy appointments_admin on public.appointments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- PRESCRIPTIONS: patient reads own; doctor manages own; admins all
create policy prescriptions_select on public.prescriptions for select to authenticated
  using (patient_id = public.my_patient_id()
         or doctor_id = public.my_doctor_id()
         or public.is_admin());
create policy prescriptions_doctor on public.prescriptions for all to authenticated
  using (doctor_id = public.my_doctor_id())
  with check (doctor_id = public.my_doctor_id());
create policy prescriptions_admin on public.prescriptions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- PAYMENTS: patient reads own; admins manage
create policy payments_select on public.payments for select to authenticated
  using (patient_id = public.my_patient_id() or public.is_admin());
create policy payments_admin on public.payments for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- API access for logged-in users (rows are still filtered by the policies)
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
