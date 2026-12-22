import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert, Modal } from '../../components/ui.jsx';
import AppointmentsTable from '../../components/AppointmentsTable.jsx';
import BookingModal from '../../components/BookingModal.jsx';
import { friendlyError } from '../../lib/helpers.js';

export default function ManageAppointments() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [rescheduling, setRescheduling] = useState(null);
  const [creating, setCreating] = useState(false);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [pick, setPick] = useState({ patient_id: '', doctor_id: '' });
  const [bookFor, setBookFor] = useState(null);

  const load = useCallback(() => {
    supabase.from('v_appointment_details').select('*').then(({ data }) => setRows(data || []));
  }, []);
  useEffect(load, [load]);

  const openCreate = async () => {
    const [{ data: p }, { data: d }] = await Promise.all([
      supabase.from('patients').select('patient_id, full_name').order('full_name'),
      supabase.from('v_doctor_directory').select('*').order('full_name'),
    ]);
    setPatients(p || []);
    setDoctors(d || []);
    setPick({ patient_id: '', doctor_id: '' });
    setCreating(true);
  };

  const continueCreate = () => {
    if (!pick.patient_id || !pick.doctor_id) return;
    const doctor = doctors.find((d) => d.doctor_id === Number(pick.doctor_id));
    setBookFor({ doctor, patientId: Number(pick.patient_id) });
    setCreating(false);
  };

  const setStatus = async (a, status) => {
    setError('');
    const { error } = await supabase.from('appointments').update({ status }).eq('appointment_id', a.appointment_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const remove = async (a) => {
    if (!confirm(`Permanently delete appointment #${a.appointment_id}?`)) return;
    const { error } = await supabase.from('appointments').delete().eq('appointment_id', a.appointment_id);
    if (error) setError(friendlyError(error));
    load();
  };

  return (
    <>
      <PageHeader title="All appointments" subtitle="Monitor, reschedule and update every appointment in the hospital.">
        <button className="btn btn-primary" onClick={openCreate}>+ Book for a patient</button>
      </PageHeader>
      <Alert>{error}</Alert>
      <AppointmentsTable
        rows={rows}
        actions={(a) => (
          <>
            <select className="inline-select" value={a.status} onChange={(e) => setStatus(a, e.target.value)} aria-label="Change status">
              <option>Scheduled</option><option>Completed</option><option>Cancelled</option><option>No-Show</option>
            </select>
            <button className="btn btn-sm btn-light" onClick={() => setRescheduling(a)}>Reschedule</button>
            <button className="btn btn-sm btn-danger" onClick={() => remove(a)}>Delete</button>
          </>
        )}
      />

      {creating && (
        <Modal title="Book for a patient" onClose={() => setCreating(false)}>
          <label>Patient
            <select value={pick.patient_id} onChange={(e) => setPick({ ...pick, patient_id: e.target.value })}>
              <option value="">Select patient…</option>
              {patients.map((p) => <option key={p.patient_id} value={p.patient_id}>{p.full_name} (#{p.patient_id})</option>)}
            </select>
          </label>
          <label>Doctor
            <select value={pick.doctor_id} onChange={(e) => setPick({ ...pick, doctor_id: e.target.value })}>
              <option value="">Select doctor…</option>
              {doctors.map((d) => <option key={d.doctor_id} value={d.doctor_id}>{d.full_name} — {d.specialization_name}</option>)}
            </select>
          </label>
          <div className="modal-actions">
            <button className="btn btn-light" onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn btn-primary" onClick={continueCreate} disabled={!pick.patient_id || !pick.doctor_id}>Choose time →</button>
          </div>
        </Modal>
      )}

      {bookFor && (
        <BookingModal doctor={bookFor.doctor} patientId={bookFor.patientId} asAdmin onClose={() => setBookFor(null)} onDone={load} />
      )}
      {rescheduling && (
        <BookingModal appointment={rescheduling} onClose={() => setRescheduling(null)} onDone={load} />
      )}
    </>
  );
}
