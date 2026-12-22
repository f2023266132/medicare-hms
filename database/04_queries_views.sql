-- =====================================================================
-- MediCare HMS | 04_queries_views.sql
-- Joins, subqueries, CTEs and views used by the app.
-- security_invoker = true: every view respects the caller's row-level
-- security, so patients and doctors only ever see their own rows.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A. LISTINGS (INNER JOIN, LEFT JOIN, SELF JOIN, COALESCE)
-- ---------------------------------------------------------------------

-- Appointment listing: INNER JOIN to 4 tables + LEFT JOIN to payments.
-- Used by: every Appointments page, dashboards.
create view public.v_appointment_details
with (security_invoker = true) as
select a.appointment_id,
       a.appointment_date,
       a.appointment_time,
       a.status,
       a.reason,
       a.created_at,
       p.patient_id,
       p.full_name                                  as patient_name,
       p.phone                                      as patient_phone,
       d.doctor_id,
       d.full_name                                  as doctor_name,
       dep.department_name,
       s.specialization_name,
       pay.payment_id,
       coalesce(pay.amount, 0)                      as amount,
       coalesce(pay.payment_status::text, 'No bill') as payment_status
  from public.appointments a
  inner join public.patients        p   on p.patient_id         = a.patient_id
  inner join public.doctors         d   on d.doctor_id          = a.doctor_id
  inner join public.departments     dep on dep.department_id    = d.department_id
  inner join public.specializations s   on s.specialization_id  = d.specialization_id
  left  join public.payments        pay on pay.appointment_id   = a.appointment_id;

-- Doctor directory with SELF JOIN (doctor -> supervising doctor).
-- Used by: Find a Doctor, Admin > Doctors.
create view public.v_doctor_directory
with (security_invoker = true) as
select d.doctor_id,
       d.full_name,
       d.phone,
       d.consultation_fee,
       d.department_id,
       dep.department_name,
       d.specialization_id,
       s.specialization_name,
       d.supervisor_id,
       coalesce(sup.full_name, 'Head of unit') as supervisor_name
  from public.doctors d
  inner join public.departments     dep on dep.department_id   = d.department_id
  inner join public.specializations s   on s.specialization_id = d.specialization_id
  left  join public.doctors         sup on sup.doctor_id       = d.supervisor_id;

-- Prescriptions with patient and doctor names.
-- Used by: Prescriptions pages (patient, doctor).
create view public.v_prescription_details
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
  inner join public.patients p on p.patient_id = pr.patient_id
  inner join public.doctors  d on d.doctor_id  = pr.doctor_id;

-- Payments with patient, appointment and doctor (LEFT JOIN: walk-in
-- charges have no appointment).
-- Used by: Payments pages (patient, admin).
create view public.v_payment_details
with (security_invoker = true) as
select pay.payment_id,
       pay.amount,
       pay.payment_date,
       pay.payment_method,
       pay.payment_status,
       coalesce(pay.description, 'Consultation fee') as description,
       pay.appointment_id,
       p.patient_id,
       p.full_name as patient_name,
       a.appointment_date,
       d.full_name as doctor_name
  from public.payments pay
  inner join public.patients     p on p.patient_id     = pay.patient_id
  left  join public.appointments a on a.appointment_id = pay.appointment_id
  left  join public.doctors      d on d.doctor_id      = a.doctor_id;

-- ---------------------------------------------------------------------
-- B. DASHBOARD VIEWS (scalar subqueries, GROUP BY)
-- ---------------------------------------------------------------------

-- Hospital totals. Used by: Admin > Dashboard (stat cards).
create view public.v_hospital_stats
with (security_invoker = true) as
select (select count(*) from public.patients)    as total_patients,
       (select count(*) from public.doctors)     as total_doctors,
       (select count(*) from public.departments) as total_departments,
       (select count(*) from public.appointments
         where appointment_date = current_date and status <> 'Cancelled')  as today_appointments,
       (select count(*) from public.appointments
         where appointment_date >= current_date and status = 'Scheduled')  as upcoming_appointments,
       (select coalesce(sum(amount), 0) from public.payments
         where payment_status = 'Paid')    as total_revenue,
       (select coalesce(sum(amount), 0) from public.payments
         where payment_status = 'Pending') as pending_amount;

-- Per-department summary (LEFT JOIN keeps departments with no doctors).
-- Used by: Admin > Dashboard (departments table), Admin > Departments.
create view public.v_department_summary
with (security_invoker = true) as
select dep.department_id,
       dep.department_name,
       dep.description,
       count(distinct d.doctor_id)                                           as doctor_count,
       count(distinct a.appointment_id)                                      as appointment_count,
       count(distinct a.appointment_id) filter (where a.status = 'Completed') as completed_count,
       coalesce(sum(pay.amount) filter (where pay.payment_status = 'Paid'), 0) as revenue
  from public.departments dep
  left join public.doctors      d   on d.department_id    = dep.department_id
  left join public.appointments a   on a.doctor_id        = d.doctor_id
  left join public.payments     pay on pay.appointment_id = a.appointment_id
 group by dep.department_id, dep.department_name, dep.description;

-- ---------------------------------------------------------------------
-- C. REPORTS (GROUP BY + HAVING, FULL OUTER JOIN, correlated subquery,
--    regular CTE, recursive CTE). Used by: Admin > Reports.
-- ---------------------------------------------------------------------

-- Returning patients: GROUP BY with HAVING (2 or more completed visits)
create view public.v_returning_patients
with (security_invoker = true) as
select p.patient_id,
       p.full_name                     as patient_name,
       coalesce(p.phone, 'No phone')   as phone,
       count(*)                        as completed_visits,
       count(distinct a.doctor_id)     as doctors_seen,
       max(a.appointment_date)         as last_visit
  from public.patients p
  inner join public.appointments a on a.patient_id = p.patient_id
 where a.status = 'Completed'
 group by p.patient_id, p.full_name, p.phone
having count(*) >= 2;

-- Billing reconciliation: FULL OUTER JOIN finds appointments with no
-- bill AND bills with no appointment (walk-in charges).
create view public.v_billing_reconciliation
with (security_invoker = true) as
select a.appointment_id,
       pay.payment_id,
       coalesce(a.patient_id, pay.patient_id)        as patient_id,
       p.full_name                                    as patient_name,
       a.appointment_date,
       coalesce(a.status::text, 'No appointment')     as appointment_status,
       coalesce(pay.amount, 0)                        as amount,
       coalesce(pay.payment_status::text, 'No bill')  as payment_status,
       case
         when a.appointment_id is null then 'Walk-in charge'
         when pay.payment_id   is null then 'Appointment not billed'
         else 'Matched'
       end                                            as match_status
  from public.appointments a
  full outer join public.payments pay on pay.appointment_id = a.appointment_id
  inner join public.patients p on p.patient_id = coalesce(a.patient_id, pay.patient_id);

-- Completed visits that are still unpaid: correlated subquery NOT EXISTS
create view public.v_unpaid_completed_visits
with (security_invoker = true) as
select a.appointment_id,
       a.appointment_date,
       p.full_name as patient_name,
       d.full_name as doctor_name,
       d.consultation_fee
  from public.appointments a
  inner join public.patients p on p.patient_id = a.patient_id
  inner join public.doctors  d on d.doctor_id  = a.doctor_id
 where a.status = 'Completed'
   and not exists (select 1
                     from public.payments pay
                    where pay.appointment_id = a.appointment_id
                      and pay.payment_status = 'Paid');

-- Monthly revenue: regular CTE + running total window function
create view public.v_monthly_revenue
with (security_invoker = true) as
with monthly as (
  select date_trunc('month', payment_date)::date as month,
         sum(amount) filter (where payment_status = 'Paid')    as collected,
         sum(amount) filter (where payment_status = 'Pending') as pending,
         count(*)                                              as bills
    from public.payments
   group by date_trunc('month', payment_date)
)
select month,
       coalesce(collected, 0)                                   as collected,
       coalesce(pending, 0)                                     as pending,
       bills,
       sum(coalesce(collected, 0)) over (order by month)        as running_total
  from monthly;

-- Doctor reporting lines: recursive CTE walks the supervisor chain
-- from each head of unit down to every junior doctor.
create view public.v_doctor_hierarchy
with (security_invoker = true) as
with recursive chain as (
  select d.doctor_id,
         d.full_name,
         d.supervisor_id,
         d.department_id,
         1                         as level,
         d.full_name::text         as reporting_line,
         array[d.doctor_id]        as visited
    from public.doctors d
   where d.supervisor_id is null
  union all
  select d.doctor_id,
         d.full_name,
         d.supervisor_id,
         d.department_id,
         c.level + 1,
         c.reporting_line || ' → ' || d.full_name,
         c.visited || d.doctor_id
    from public.doctors d
    inner join chain c on d.supervisor_id = c.doctor_id
   where d.doctor_id <> all (c.visited)
)
select c.doctor_id,
       c.full_name,
       dep.department_name,
       c.level,
       c.reporting_line
  from chain c
  inner join public.departments dep on dep.department_id = c.department_id;
