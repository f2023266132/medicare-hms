import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert, Empty, StatusBadge } from '../../components/ui.jsx';
import { formatDate, formatMoney, friendlyError, todayISO } from '../../lib/helpers.js';

// Every report is computed in the database (views and functions in
// database/04_queries_views.sql and 05_logic.sql), not filtered here.

const daysAgo = (n) => {
  const d = new Date(todayISO() + 'T00:00:00');
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const monthLabel = (m) => new Date(m + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

function Section({ title, sql, source, children }) {
  return (
    <div className="card report">
      <div className="report-head">
        <h3>{title}</h3>
        <span className="sql-tag" title={`Source: ${source}`}>{sql}</span>
      </div>
      <div className="muted small source">Source: <code>{source}</code></div>
      {children}
    </div>
  );
}

function Table({ rows, cols }) {
  if (!rows) return <p className="muted">Loading…</p>;
  if (rows.length === 0) return <Empty>No rows.</Empty>;
  return (
    <div className="table-wrap">
      <table className="compact">
        <thead><tr>{cols.map(([label]) => <th key={label}>{label}</th>)}</tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>{cols.map(([label, render]) => <td key={label}>{render(r)}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Reports() {
  const [error, setError] = useState('');
  const [from, setFrom] = useState(daysAgo(90));
  const [to, setTo] = useState(todayISO());
  const [deptRevenue, setDeptRevenue] = useState(null);
  const [monthly, setMonthly] = useState(null);
  const [showMatched, setShowMatched] = useState(false);
  const [billing, setBilling] = useState(null);
  const [unpaid, setUnpaid] = useState(null);
  const [returning, setReturning] = useState(null);
  const [hierarchy, setHierarchy] = useState(null);

  const fail = (e) => e && setError(friendlyError(e));

  // Table-valued function with parameters
  const loadDeptRevenue = useCallback(async () => {
    setDeptRevenue(null);
    const { data, error } = await supabase.rpc('get_department_revenue', { p_from: from, p_to: to });
    fail(error);
    setDeptRevenue(data || []);
  }, [from, to]);
  useEffect(() => { loadDeptRevenue(); }, [loadDeptRevenue]);

  // FULL OUTER JOIN view; the filter runs in SQL (WHERE match_status <> 'Matched')
  useEffect(() => {
    let q = supabase.from('v_billing_reconciliation').select('*').order('patient_name');
    if (!showMatched) q = q.neq('match_status', 'Matched');
    q.then(({ data, error }) => { fail(error); setBilling(data || []); });
  }, [showMatched]);

  useEffect(() => {
    supabase.from('v_monthly_revenue').select('*').order('month')
      .then(({ data, error }) => { fail(error); setMonthly(data || []); });
    supabase.from('v_unpaid_completed_visits').select('*').order('appointment_date')
      .then(({ data, error }) => { fail(error); setUnpaid(data || []); });
    supabase.from('v_returning_patients').select('*').order('completed_visits', { ascending: false })
      .then(({ data, error }) => { fail(error); setReturning(data || []); });
    supabase.from('v_doctor_hierarchy').select('*').order('reporting_line')
      .then(({ data, error }) => { fail(error); setHierarchy(data || []); });
  }, []);

  const maxMonth = Math.max(1, ...(monthly || []).map((m) => Number(m.collected) + Number(m.pending)));

  return (
    <>
      <PageHeader title="Reports" subtitle="Live reports computed by SQL views and functions in Supabase." />
      <Alert>{error}</Alert>

      <Section title="Department performance" sql="RETURNS TABLE function · LEFT JOIN · GROUP BY" source="rpc get_department_revenue(p_from, p_to)">
        <div className="filters report-filters">
          <label>From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} /></label>
          <label>To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} /></label>
        </div>
        <Table rows={deptRevenue} cols={[
          ['Department', (r) => <strong>{r.department_name}</strong>],
          ['Appointments', (r) => r.appointments],
          ['Completed', (r) => r.completed],
          ['Cancelled', (r) => r.cancelled],
          ['Revenue', (r) => formatMoney(r.revenue)],
          ['Average bill', (r) => formatMoney(r.avg_bill)],
        ]} />
      </Section>

      <Section title="Monthly revenue" sql="CTE (WITH) · window SUM() OVER" source="v_monthly_revenue">
        {monthly && monthly.length > 0 && (
          <div className="month-bars">
            {monthly.map((m) => (
              <div key={m.month} className="month-bar">
                <div className="bar-stack" title={`Collected ${formatMoney(m.collected)} · Pending ${formatMoney(m.pending)}`}>
                  <span className="pending" style={{ height: `${(Number(m.pending) / maxMonth) * 100}%` }} />
                  <span className="collected" style={{ height: `${(Number(m.collected) / maxMonth) * 100}%` }} />
                </div>
                <div className="small">{monthLabel(m.month)}</div>
              </div>
            ))}
            <div className="legend small"><span className="dot collected" /> Collected <span className="dot pending" /> Pending</div>
          </div>
        )}
        <Table rows={monthly} cols={[
          ['Month', (r) => monthLabel(r.month)],
          ['Collected', (r) => formatMoney(r.collected)],
          ['Pending', (r) => formatMoney(r.pending)],
          ['Bills', (r) => r.bills],
          ['Running total', (r) => <strong>{formatMoney(r.running_total)}</strong>],
        ]} />
      </Section>

      <div className="two-col">
        <Section title="Billing reconciliation" sql="FULL OUTER JOIN · COALESCE" source="v_billing_reconciliation">
          <label className="check">
            <input type="checkbox" checked={showMatched} onChange={(e) => setShowMatched(e.target.checked)} /> Show matched rows too
          </label>
          <Table rows={billing} cols={[
            ['Patient', (r) => r.patient_name],
            ['Appt', (r) => (r.appointment_id ? `#${r.appointment_id}` : '—')],
            ['Bill', (r) => (r.payment_id ? `#${r.payment_id}` : '—')],
            ['Amount', (r) => formatMoney(r.amount)],
            ['Result', (r) => <span className={`badge ${r.match_status === 'Matched' ? 'badge-paid' : 'badge-pending'}`}>{r.match_status}</span>],
          ]} />
        </Section>

        <Section title="Completed visits not yet paid" sql="Correlated subquery · NOT EXISTS" source="v_unpaid_completed_visits">
          <Table rows={unpaid} cols={[
            ['#', (r) => r.appointment_id],
            ['Date', (r) => formatDate(r.appointment_date)],
            ['Patient', (r) => r.patient_name],
            ['Doctor', (r) => r.doctor_name],
            ['Fee', (r) => formatMoney(r.consultation_fee)],
          ]} />
        </Section>
      </div>

      <div className="two-col">
        <Section title="Returning patients (2+ completed visits)" sql="GROUP BY · HAVING · INNER JOIN" source="v_returning_patients">
          <Table rows={returning} cols={[
            ['Patient', (r) => <strong>{r.patient_name}</strong>],
            ['Phone', (r) => r.phone],
            ['Visits', (r) => r.completed_visits],
            ['Doctors seen', (r) => r.doctors_seen],
            ['Last visit', (r) => formatDate(r.last_visit)],
          ]} />
        </Section>

        <Section title="Doctor reporting lines" sql="Recursive CTE · SELF JOIN" source="v_doctor_hierarchy">
          <Table rows={hierarchy} cols={[
            ['Level', (r) => <StatusBadge status={`Level ${r.level}`} />],
            ['Reporting line', (r) => <span style={{ paddingLeft: (r.level - 1) * 14 }}>{r.reporting_line}</span>],
            ['Department', (r) => r.department_name],
          ]} />
        </Section>
      </div>
    </>
  );
}
