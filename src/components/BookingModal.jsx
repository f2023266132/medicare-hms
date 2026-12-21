import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Modal, Alert } from './ui.jsx';
import { TIME_SLOTS, todayISO, formatTime, formatMoney, friendlyError } from '../lib/helpers.js';

/**
 * Book a new appointment (pass `doctor` + `patientId`)
 * or reschedule one (pass `appointment` from v_appointment_details).
 */
export default function BookingModal({ doctor, patientId, appointment, onClose, onDone }) {
  const isReschedule = Boolean(appointment);
  const doctorId = isReschedule ? appointment.doctor_id : doctor.doctor_id;
  const doctorName = isReschedule ? appointment.doctor_name : doctor.full_name;

  // After the last slot (16:30) default to tomorrow
  const firstBookableDate = () => {
    if (new Date().toTimeString().slice(0, 5) < '16:30') return todayISO();
    const d = new Date(todayISO() + 'T00:00:00');
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [date, setDate] = useState(isReschedule ? appointment.appointment_date : firstBookableDate());
  const [time, setTime] = useState('');
  const [reason, setReason] = useState(isReschedule ? appointment.reason || '' : '');
  const [booked, setBooked] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setTime('');
    if (!date) return;
    supabase
      .rpc('get_booked_slots', { p_doctor_id: doctorId, p_date: date })
      .then(({ data }) => setBooked((data || []).map((r) => (typeof r === 'string' ? r : r.get_booked_slots))));
  }, [date, doctorId]);

  // Hide slots that have already passed today
  const nowTime = new Date().toTimeString().slice(0, 8);
  const isPast = (slot) => date === todayISO() && slot <= nowTime;

  const submit = async () => {
    setError('');
    if (!date || !time) return setError('Please pick a date and a time slot.');
    setBusy(true);
    let res;
    if (isReschedule) {
      res = await supabase
        .from('appointments')
        .update({ appointment_date: date, appointment_time: time, reason, status: 'Scheduled' })
        .eq('appointment_id', appointment.appointment_id);
    } else {
      res = await supabase.from('appointments').insert({
        patient_id: patientId,
        doctor_id: doctorId,
        appointment_date: date,
        appointment_time: time,
        reason,
      });
    }
    setBusy(false);
    if (res.error) return setError(friendlyError(res.error));
    onDone?.();
    onClose();
  };

  return (
    <Modal title={isReschedule ? 'Reschedule appointment' : 'Book appointment'} onClose={onClose} wide>
      <p className="muted">
        With <strong>{doctorName}</strong>
        {doctor && <> · {doctor.specialization_name} · Fee {formatMoney(doctor.consultation_fee)}</>}
      </p>
      <Alert>{error}</Alert>
      <label>Date
        <input type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="label">Available time slots</div>
      <div className="slots">
        {TIME_SLOTS.map((slot) => {
          const taken = booked.includes(slot) &&
            !(isReschedule && slot === appointment.appointment_time && date === appointment.appointment_date);
          const disabled = taken || isPast(slot);
          return (
            <button
              type="button"
              key={slot}
              disabled={disabled}
              className={`slot ${time === slot ? 'selected' : ''}`}
              onClick={() => setTime(slot)}
              title={taken ? 'Already booked' : ''}
            >
              {formatTime(slot)}
            </button>
          );
        })}
      </div>
      <label>Reason for visit
        <textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Chest pain, follow-up visit…" />
      </label>
      <div className="modal-actions">
        <button className="btn btn-light" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={submit} disabled={busy || !time}>
          {busy ? 'Saving…' : isReschedule ? 'Confirm new time' : 'Confirm booking'}
        </button>
      </div>
    </Modal>
  );
}
