export const todayISO = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

export const formatTime = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
};

export const formatDate = (d) =>
  d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const formatMoney = (n) => `Rs. ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 0 })}`;

// ---------- Validation ----------
export const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const isValidPhone = (p) => !p || /^[0-9+\- ]{7,20}$/.test(p);

// Turn database errors into friendly messages (names from database/03_rules.sql)
export const friendlyError = (error) => {
  if (!error) return '';
  const msg = error.message || String(error);
  const map = [
    ['uq_appointments_doctor_slot', 'That time slot was just booked. Please choose another.'],
    ['uq_appointments_patient_slot', 'The patient already has an appointment at that time.'],
    ['chk_appointments_', 'Appointments are 30-minute slots between 9:00 AM and 4:30 PM.'],
    ['phone_format', 'Phone number must be 7–20 digits (may include + or -).'],
    ['chk_doctors_fee_positive', 'Consultation fee must be more than 0.'],
    ['chk_payments_amount_positive', 'Amount must be more than 0.'],
    ['chk_payments_paid_has_method', 'Choose a payment method for a paid payment.'],
    ['chk_doctors_not_own_supervisor', 'A doctor cannot supervise themselves.'],
    ['chk_patients_dob_past', 'Date of birth cannot be in the future.'],
    ['uq_departments_name', 'A department with this name already exists.'],
    ['uq_specializations_name', 'This specialization already exists.'],
    ['row-level security', 'You do not have permission to do that.'],
    ['violates foreign key', 'This record is still used elsewhere and cannot be removed.'],
    ['duplicate key', 'A record with these details already exists.'],
  ];
  const hit = map.find(([key]) => msg.includes(key));
  return hit ? hit[1] : msg;
};
