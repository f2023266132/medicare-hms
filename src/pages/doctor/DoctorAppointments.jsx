import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader, Alert } from '../../components/ui.jsx';
import AppointmentsTable from '../../components/AppointmentsTable.jsx';
import PrescriptionModal from '../../components/PrescriptionModal.jsx';
import { friendlyError } from '../../lib/helpers.js';

export default function DoctorAppointments() {
  const { profile } = useAuth();
  const doctorId = profile?.doctor?.doctor_id;
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [rxFor, setRxFor] = useState(null);

  const load = useCallback(() => {
    if (!doctorId) return;
    supabase.from('v_appointment_details').select('*').eq('doctor_id', doctorId).then(({ data }) => setRows(data || []));
  }, [doctorId]);
  useEffect(load, [load]);

  const setStatus = async (a, status) => {
    setError('');
    const { error } = await supabase.from('appointments').update({ status }).eq('appointment_id', a.appointment_id);
    if (error) setError(friendlyError(error));
    load();
  };

  return (
    <>
      <PageHeader title="My appointments" subtitle="Update visit status and write prescriptions." />
      <Alert>{error}</Alert>
      <AppointmentsTable
        rows={rows}
        show={['patient']}
        defaultWhen="upcoming"
        actions={(a) => (
          <>
            <select
              className="inline-select"
              value={a.status}
              onChange={(e) => setStatus(a, e.target.value)}
              aria-label="Change status"
            >
              <option>Scheduled</option><option>Completed</option><option>Cancelled</option><option>No-Show</option>
            </select>
            {a.status !== 'Cancelled' && (
              <button className="btn btn-sm btn-light" onClick={() => setRxFor(a)}>+ ℞</button>
            )}
          </>
        )}
      />
      {rxFor && (
        <PrescriptionModal appointment={rxFor} doctorId={doctorId} onClose={() => setRxFor(null)} />
      )}
    </>
  );
}
