import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient.js';
import { Modal, Alert } from './ui.jsx';
import { todayISO, formatTime, formatMoney, friendlyError } from '../lib/helpers.js';

/**
 * Book a new appointment (pass `doctor` + `patientId`; `asAdmin` when an
 * admin books for a patient) or reschedule one (pass `appointment`).
 *
 * Database calls (see database/05_logic.sql):
 *   supabase.rpc('get_available_slots')       – RETURNS TABLE function
 *   supabase.rpc('calculate_appointment_fee') – scalar function
 *   supabase.rpc('book_appointment')          – multi-step booking action
 */
export default function BookingModal({ doctor, patientId, asAdmin = false, appointment, onClose, onDone }) {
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
  const [slots, setSlots] = useState([]);
  const [fee, setFee] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Slots for the chosen day (table-valued function)
  useEffect(() => {
    setTime('');
    if (!date) return;
    supabase
      .rpc('get_available_slots', { p_doctor_id: doctorId, p_date: date })
      .then(({ data, error }) => {
        if (error) setError(friendlyError(error));
        setSlots(data || []);
      });
  }, [date, doctorId]);

  // Fee after discounts (scalar function)
  useEffect(() => {
    if (isReschedule || !patientId) return;
    supabase
      .rpc('calculate_appointment_fee', { p_doctor_id: doctorId, p_patient_id: patientId })
      .then(({ data }) => setFee(data));
  }, [doctorId, patientId, isReschedule]);

  const nowTime = new Date().toTimeString().slice(0, 8);
  const isPast = (slot) => date === todayISO() && slot <= nowTime;

  const submit = async () => {
    setError('');
    if (!date || !time) return setError('Please pick a date and a time slot.');
    setBusy(true);

    if (isReschedule) {
      const { error } = await supabase
        .from('appointments')
        .update({ appointment_date: date, appointment_time: time, reason, status: 'Scheduled' })
        .eq('appointment_id', appointment.appointment_id);
      setBusy(false);
      if (error) return setError(friendlyError(error));
      onDone?.();
      return onClose();
    }

    // Multi-step booking in one database transaction
    const { data, error } = await supabase.rpc('book_appointment', {
      p_doctor_id: doctorId,
      p_date: date,
      p_time: time,
      p_reason: reason,
      p_patient_id: asAdmin ? patientId : null,
    });
    setBusy(false);
    if (error) return setError(friendlyError(error));
    onDone?.(data);
    onClose();
  };

  const fullFee = doctor?.consultation_fee;
  const discounted = fee !== null && fullFee && Number(fee) < Number(fullFee);

  return (
    <Modal title={isReschedule ? 'Reschedule appointment' : 'Book appointment'} onClose={onClose} wide>
      <p className="muted">
        With <strong>{doctorName}</strong>
        {doctor && <> · {doctor.specialization_name}</>}
      </p>
      {!isReschedule && fee !== null && (
        <div className="fee-box">
          Consultation fee: <strong>{formatMoney(fee)}</strong>
          {discounted && (
            <> <s className="muted">{formatMoney(fullFee)}</s> <span className="badge badge-paid">Discount applied</span></>
          )}
          <div className="muted small">20% off follow-ups within 30 days · 10% off for patients aged 60+</div>
        </div>
      )}
      <Alert>{error}</Alert>
      <label>Date
        <input type="date" value={date} min={todayISO()} onChange={(e) => setDate(e.target.value)} />
      </label>
      <div className="label">Available time slots</div>
      <div className="slots">
        {slots.map(({ slot_time, is_available }) => {
          const ownSlot = isReschedule && slot_time === appointment.appointment_time && date === appointment.appointment_date;
          const disabled = (!is_available && !ownSlot) || isPast(slot_time);
          return (
            <button
              type="button"
              key={slot_time}
              disabled={disabled}
              className={`slot ${time === slot_time ? 'selected' : ''}`}
              onClick={() => setTime(slot_time)}
              title={!is_available ? 'Already booked' : ''}
            >
              {formatTime(slot_time)}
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
