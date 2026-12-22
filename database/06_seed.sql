-- =====================================================================
-- MediCare HMS | 06_seed.sql
-- Sample data for testing only. Dates are relative to today so the
-- dashboards and reports always show recent activity.
-- Sample people have no login yet (auth_id is NULL). Registering on the
-- website with one of these emails links the login to that record,
-- e.g. register as admin@medicare.demo to become the admin.
-- =====================================================================

-- Departments and specializations
insert into public.departments (department_name, description) values
  ('Cardiology',       'Heart and blood vessel care'),
  ('Neurology',        'Brain and nervous system'),
  ('Orthopedics',      'Bones, joints and muscles'),
  ('Pediatrics',       'Care for infants and children'),
  ('General Medicine', 'General check-ups and common illnesses'),
  ('Dermatology',      'Skin, hair and nails');

insert into public.specializations (specialization_name) values
  ('Cardiologist'), ('Neurologist'), ('Orthopedic Surgeon'),
  ('Pediatrician'), ('General Physician'), ('Dermatologist');

-- People (users rows first; role is set by triggers when profiles are added)
insert into public.users (username, email) values
  ('Hospital Admin',      'admin@medicare.demo'),
  ('Dr. Sara Malik',      'sara.malik@medicare.demo'),
  ('Dr. Bilal Ahmed',     'bilal.ahmed@medicare.demo'),
  ('Dr. Hina Qureshi',    'hina.qureshi@medicare.demo'),
  ('Dr. Usman Tariq',     'usman.tariq@medicare.demo'),
  ('Dr. Ayesha Siddiqui', 'ayesha.siddiqui@medicare.demo'),
  ('Dr. Kamran Javed',    'kamran.javed@medicare.demo'),
  ('Dr. Fatima Noor',     'fatima.noor@medicare.demo'),
  ('Dr. Zain Abbas',      'zain.abbas@medicare.demo'),
  ('Ali Raza',            'ali.raza@medicare.demo'),
  ('Maria Khan',          'maria.khan@medicare.demo'),
  ('Ahmed Hassan',        'ahmed.hassan@medicare.demo'),
  ('Zara Sheikh',         'zara.sheikh@medicare.demo'),
  ('Imran Butt',          'imran.butt@medicare.demo'),
  ('Sana Iqbal',          'sana.iqbal@medicare.demo'),
  ('Hamza Ali',           'hamza.ali@medicare.demo'),
  ('Nadia Pervez',        'nadia.pervez@medicare.demo');

insert into public.admins (user_id, full_name, phone)
select user_id, username, '042-111-222-333'
  from public.users where email = 'admin@medicare.demo';

insert into public.patients (user_id, full_name, gender, date_of_birth, phone, address)
select u.user_id, v.full_name, v.gender::public.gender_type, v.dob::date, v.phone, v.address
  from (values
    ('ali.raza@medicare.demo',     'Ali Raza',     'Male',   '1958-03-14', '0300-1234567', 'Johar Town, Lahore'),
    ('maria.khan@medicare.demo',   'Maria Khan',   'Female', '1992-07-22', '0321-7654321', 'DHA Phase 5, Lahore'),
    ('ahmed.hassan@medicare.demo', 'Ahmed Hassan', 'Male',   '1985-11-02', '0333-1112223', 'Gulberg III, Lahore'),
    ('zara.sheikh@medicare.demo',  'Zara Sheikh',  'Female', '2016-05-30', '0345-9988776', 'Model Town, Lahore'),
    ('imran.butt@medicare.demo',   'Imran Butt',   'Male',   '1974-01-19', '0301-4455667', 'Bahria Town, Lahore'),
    ('sana.iqbal@medicare.demo',   'Sana Iqbal',   'Female', '1999-09-09', '0322-5566778', 'Township, Lahore'),
    ('hamza.ali@medicare.demo',    'Hamza Ali',    'Male',   '2004-12-12', null,           'Wapda Town, Lahore'),
    ('nadia.pervez@medicare.demo', 'Nadia Pervez', 'Female', '1950-04-01', '0300-9090909', 'Cantt, Lahore')
  ) as v(email, full_name, gender, dob, phone, address)
  inner join public.users u on u.email = v.email;

-- Doctors, inserted level by level so supervisors exist first
-- Level 1: heads of unit
insert into public.doctors (user_id, full_name, phone, department_id, specialization_id, consultation_fee)
select u.user_id, u.username, v.phone, dep.department_id, s.specialization_id, v.fee
  from (values
    ('sara.malik@medicare.demo',  '0300-5550001', 'Cardiology',       'Cardiologist',      3000),
    ('usman.tariq@medicare.demo', '0300-5550004', 'Neurology',        'Neurologist',       3500),
    ('kamran.javed@medicare.demo','0300-5550006', 'Pediatrics',       'Pediatrician',      2000),
    ('zain.abbas@medicare.demo',  '0300-5550008', 'General Medicine', 'General Physician', 1500)
  ) as v(email, phone, department, specialization, fee)
  inner join public.users           u   on u.email = v.email
  inner join public.departments     dep on dep.department_name = v.department
  inner join public.specializations s   on s.specialization_name = v.specialization;

-- Level 2: report to a head
insert into public.doctors (user_id, full_name, phone, department_id, specialization_id, supervisor_id, consultation_fee)
select u.user_id, u.username, v.phone, sup.department_id, sup.specialization_id, sup.doctor_id, v.fee
  from (values
    ('bilal.ahmed@medicare.demo',     '0300-5550002', 'Dr. Sara Malik',   2500),
    ('ayesha.siddiqui@medicare.demo', '0300-5550005', 'Dr. Usman Tariq',  2800),
    ('fatima.noor@medicare.demo',     '0300-5550007', 'Dr. Kamran Javed', 1800)
  ) as v(email, phone, supervisor, fee)
  inner join public.users   u   on u.email = v.email
  inner join public.doctors sup on sup.full_name = v.supervisor;

-- Level 3: reports to a level-2 doctor
insert into public.doctors (user_id, full_name, phone, department_id, specialization_id, supervisor_id, consultation_fee)
select u.user_id, u.username, '0300-5550003', sup.department_id, sup.specialization_id, sup.doctor_id, 2000
  from public.users u
  inner join public.doctors sup on sup.full_name = 'Dr. Bilal Ahmed'
 where u.email = 'hina.qureshi@medicare.demo';

-- Appointments with their payments.
-- pay_status 'None' = no bill yet (shows in billing reconciliation).
with src as (
  select p.patient_id, d.doctor_id, d.consultation_fee,
         current_date + v.day_offset as appointment_date,
         v.slot::time                as appointment_time,
         v.status::public.appointment_status as status,
         v.reason, v.pay_status, v.pay_method
    from (values
      -- patient email,              doctor,               day, time,    status,      reason,                   payment,   method
      ('ali.raza@medicare.demo',     'Dr. Sara Malik',      -75, '10:00', 'Completed', 'Chest pain',             'Paid',    'Cash'),
      ('ali.raza@medicare.demo',     'Dr. Sara Malik',      -45, '10:30', 'Completed', 'ECG follow-up',          'Paid',    'Card'),
      ('ali.raza@medicare.demo',     'Dr. Bilal Ahmed',     -12, '11:00', 'Completed', 'Blood pressure review',  'Pending', null),
      ('ali.raza@medicare.demo',     'Dr. Sara Malik',        5, '09:30', 'Scheduled', 'Quarterly check-up',     'Pending', null),
      ('maria.khan@medicare.demo',   'Dr. Usman Tariq',     -60, '14:00', 'Completed', 'Migraine',               'Paid',    'Online'),
      ('maria.khan@medicare.demo',   'Dr. Ayesha Siddiqui', -20, '15:00', 'Completed', 'Migraine follow-up',     'Paid',    'Online'),
      ('maria.khan@medicare.demo',   'Dr. Zain Abbas',       -3, '12:00', 'Cancelled', 'Flu',                    'Cancelled', null),
      ('ahmed.hassan@medicare.demo', 'Dr. Zain Abbas',      -30, '09:00', 'Completed', 'Fever and cough',        'Paid',    'Cash'),
      ('ahmed.hassan@medicare.demo', 'Dr. Hina Qureshi',     -8, '13:30', 'Completed', 'Palpitations',           'None',    null),
      ('ahmed.hassan@medicare.demo', 'Dr. Usman Tariq',       2, '10:00', 'Scheduled', 'Headaches',              'Pending', null),
      ('zara.sheikh@medicare.demo',  'Dr. Kamran Javed',    -50, '11:30', 'Completed', 'Vaccination',            'Paid',    'Cash'),
      ('zara.sheikh@medicare.demo',  'Dr. Fatima Noor',     -15, '12:30', 'Completed', 'Ear infection',          'Paid',    'Card'),
      ('zara.sheikh@medicare.demo',  'Dr. Kamran Javed',      7, '11:00', 'Scheduled', 'Growth check',           'Pending', null),
      ('imran.butt@medicare.demo',   'Dr. Sara Malik',      -25, '15:30', 'No-Show',   'Chest tightness',        'Cancelled', null),
      ('imran.butt@medicare.demo',   'Dr. Bilal Ahmed',       0, '16:00', 'Scheduled', 'Cholesterol results',    'Pending', null),
      ('sana.iqbal@medicare.demo',   'Dr. Zain Abbas',       -5, '10:30', 'Completed', 'Allergy',                'Pending', null),
      ('sana.iqbal@medicare.demo',   'Dr. Ayesha Siddiqui',   0, '14:30', 'Scheduled', 'Dizziness',              'Pending', null),
      ('hamza.ali@medicare.demo',    'Dr. Zain Abbas',      -90, '09:30', 'Completed', 'Sports injury',          'Paid',    'Cash'),
      ('nadia.pervez@medicare.demo', 'Dr. Sara Malik',      -40, '09:00', 'Completed', 'Heart check-up',         'Paid',    'Bank Transfer'),
      ('nadia.pervez@medicare.demo', 'Dr. Usman Tariq',     -10, '16:30', 'Completed', 'Memory concerns',        'Paid',    'Card'),
      ('nadia.pervez@medicare.demo', 'Dr. Sara Malik',       10, '10:00', 'Scheduled', 'Follow-up',              'Pending', null)
    ) as v(email, doctor, day_offset, slot, status, reason, pay_status, pay_method)
    inner join public.users    u on u.email = v.email
    inner join public.patients p on p.user_id = u.user_id
    inner join public.doctors  d on d.full_name = v.doctor
),
new_appointments as (
  insert into public.appointments (patient_id, doctor_id, appointment_date, appointment_time, status, reason)
  select patient_id, doctor_id, appointment_date, appointment_time, status, reason from src
  returning appointment_id, patient_id, doctor_id, appointment_date, appointment_time
)
insert into public.payments (patient_id, appointment_id, amount, payment_date, payment_method, payment_status)
select s.patient_id, n.appointment_id, s.consultation_fee,
       least(s.appointment_date, current_date),
       s.pay_method::public.payment_method, s.pay_status::public.payment_status
  from new_appointments n
  inner join src s on s.patient_id       = n.patient_id
                  and s.doctor_id        = n.doctor_id
                  and s.appointment_date = n.appointment_date
                  and s.appointment_time = n.appointment_time
 where s.pay_status <> 'None';

-- Walk-in charges with no appointment (shows in billing reconciliation)
insert into public.payments (patient_id, amount, payment_date, payment_method, payment_status, description)
select p.patient_id, v.amount, current_date + v.day_offset,
       v.method::public.payment_method, v.status::public.payment_status, v.description
  from (values
    ('ali.raza@medicare.demo',    1800, -44, 'Cash', 'Paid',    'Lab test: lipid profile'),
    ('imran.butt@medicare.demo',  2500,  -2, null,   'Pending', 'X-ray chest')
  ) as v(email, amount, day_offset, method, status, description)
  inner join public.users    u on u.email = v.email
  inner join public.patients p on p.user_id = u.user_id;

-- Prescriptions for some completed visits (patient and doctor are filled
-- in from the appointment by trigger trg_prescriptions_fill)
insert into public.prescriptions (appointment_id, patient_id, doctor_id, prescription_date, medication_details, instructions)
select a.appointment_id, a.patient_id, a.doctor_id, a.appointment_date, v.meds, v.instructions
  from (values
    ('Chest pain',      E'Aspirin 75mg - once daily\nAtorvastatin 20mg - once at night', 'Avoid heavy exercise for 2 weeks.'),
    ('Migraine',        E'Sumatriptan 50mg - at onset of headache\nParacetamol 500mg - as needed', 'Keep a headache diary.'),
    ('Fever and cough', E'Paracetamol 500mg - 3 times a day for 5 days\nCough syrup 10ml - twice a day', 'Drink plenty of fluids.'),
    ('Ear infection',   E'Amoxicillin syrup 250mg/5ml - 5ml three times a day for 7 days', null),
    ('Memory concerns', E'Vitamin B12 1000mcg - once daily', 'Follow-up in 4 weeks with blood test results.')
  ) as v(reason, meds, instructions)
  inner join public.appointments a on a.reason = v.reason and a.status = 'Completed';
