// Appointment slots: every 30 minutes from 09:00 to 16:30
export const TIME_SLOTS = (() => {
  const slots = [];
  for (let h = 9; h <= 16; h++) {
    for (const m of [0, 30]) {
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`);
    }
  }
  return slots;
})();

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

// Turn database errors into friendly messages
export const friendlyError = (error) => {
  if (!error) return '';
  const msg = error.message || String(error);
  if (msg.includes('uq_doctor_slot')) return 'That time slot was just booked. Please choose another.';
  if (msg.includes('uq_patient_slot')) return 'You already have an appointment at that time.';
  if (msg.includes('row-level security')) return 'You do not have permission to do that.';
  if (msg.includes('violates foreign key')) return 'This record is still used elsewhere and cannot be removed.';
  if (msg.includes('duplicate key')) return 'A record with this name already exists.';
  if (msg.includes('phone_check')) return 'Phone number must be 7–20 digits (may include + or -).';
  return msg;
};
