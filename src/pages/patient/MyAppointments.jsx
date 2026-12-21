import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert } from '../../components/ui.jsx';
import AppointmentsTable from '../../components/AppointmentsTable.jsx';
import BookingModal from '../../components/BookingModal.jsx';
import { friendlyError, todayISO } from '../../lib/helpers.js';

export default function MyAppointments() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [rescheduling, setRescheduling] = useState(null);

  const load = useCallback(() => {
    supabase.from('v_appointment_details').select('*').then(({ data }) => setRows(data || []));
  }, []);
  useEffect(load, [load]);

  const cancel = async (a) => {
    if (!confirm(`Cancel your appointment with ${a.doctor_name}?`)) return;
    const { error } = await supabase.from('appointments').update({ status: 'Cancelled' }).eq('appointment_id', a.appointment_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const canChange = (a) => a.status === 'Scheduled' && a.appointment_date >= todayISO();

  return (
    <>
      <PageHeader title="My appointments" subtitle="Upcoming and past visits. You can cancel or reschedule upcoming ones." />
      <Alert>{error}</Alert>
      <AppointmentsTable
        rows={rows}
        show={['doctor']}
        actions={(a) =>
          canChange(a) && (
            <>
              <button className="btn btn-sm btn-light" onClick={() => setRescheduling(a)}>Reschedule</button>
              <button className="btn btn-sm btn-danger" onClick={() => cancel(a)}>Cancel</button>
            </>
          )
        }
      />
      {rescheduling && (
        <BookingModal appointment={rescheduling} onClose={() => setRescheduling(null)} onDone={load} />
      )}
    </>
  );
}
