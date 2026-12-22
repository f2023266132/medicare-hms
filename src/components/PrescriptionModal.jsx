import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Modal, Alert } from './ui.jsx';
import { formatDate, formatTime, friendlyError } from '../lib/helpers.js';

/**
 * Create or edit a prescription (doctor or admin).
 * - existing: row from v_prescription_details (edit mode)
 * - appointment: pre-selected appointment (from v_appointment_details)
 * - doctorId: limit appointment list to this doctor (doctor mode)
 */
export default function PrescriptionModal({ existing, appointment, doctorId, onClose, onDone }) {
  const [appointments, setAppointments] = useState([]);
  const [appointmentId, setAppointmentId] = useState(
    existing?.appointment_id ?? appointment?.appointment_id ?? ''
  );
  const [medication, setMedication] = useState(existing?.medication_details ?? '');
  const [instructions, setInstructions] = useState(existing?.instructions ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let query = supabase
      .from('v_appointment_details')
      .select('appointment_id, appointment_date, appointment_time, patient_name, status, doctor_id')
      .neq('status', 'Cancelled')
      .order('appointment_date', { ascending: false });
    if (doctorId) query = query.eq('doctor_id', doctorId);
    query.then(({ data }) => setAppointments(data || []));
  }, [doctorId]);

  const submit = async () => {
    setError('');
    if (!appointmentId) return setError('Please choose the appointment this prescription belongs to.');
    if (!medication.trim()) return setError('Please enter the medicines and dosage.');
    setBusy(true);

    const appt = appointments.find((a) => a.appointment_id === Number(appointmentId));
    // patient_id / doctor_id are filled in by the database trigger from the appointment
    const payload = {
      appointment_id: Number(appointmentId),
      patient_id: existing?.patient_id ?? 0,
      doctor_id: existing?.doctor_id ?? appt?.doctor_id ?? doctorId,
      medication_details: medication.trim(),
      instructions: instructions.trim() || null,
    };

    const res = existing
      ? await supabase.from('prescriptions').update(payload).eq('prescription_id', existing.prescription_id)
      : await supabase.from('prescriptions').insert(payload);

    setBusy(false);
    if (res.error) return setError(friendlyError(res.error));
    onDone?.();
    onClose();
  };

  return (
    <Modal title={existing ? 'Edit prescription' : 'New prescription'} onClose={onClose} wide>
      <Alert>{error}</Alert>
      <label>Appointment
        <select value={appointmentId} onChange={(e) => setAppointmentId(e.target.value)} disabled={Boolean(existing)}>
          <option value="">Select appointment…</option>
          {appointments.map((a) => (
            <option key={a.appointment_id} value={a.appointment_id}>
              #{a.appointment_id} · {a.patient_name} · {formatDate(a.appointment_date)} {formatTime(a.appointment_time)} ({a.status})
            </option>
          ))}
        </select>
      </label>
      <label>Medicines and dosage *
        <textarea
          rows={5}
          value={medication}
          onChange={(e) => setMedication(e.target.value)}
          placeholder={'Paracetamol 500mg – 1 tablet, 3 times a day, 5 days\nAmoxicillin 250mg – 1 capsule, twice a day, 7 days'}
        />
      </label>
      <label>Instructions
        <textarea rows={3} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Take after meals. Drink plenty of water. Follow-up in 1 week." />
      </label>
      <div className="modal-actions">
        <button className="btn btn-light" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={submit} disabled={busy}>{busy ? 'Saving…' : 'Save prescription'}</button>
      </div>
    </Modal>
  );
}
