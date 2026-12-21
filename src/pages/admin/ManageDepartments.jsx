import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient.js';
import { PageHeader, Alert, Modal, Empty } from '../../components/ui.jsx';
import { friendlyError } from '../../lib/helpers.js';

export default function ManageDepartments() {
  const [depts, setDepts] = useState([]);
  const [specs, setSpecs] = useState([]);
  const [editing, setEditing] = useState(null); // department being edited or {} for new
  const [newSpec, setNewSpec] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => {
    supabase.from('v_department_summary').select('*').order('department_name').then(async ({ data: summary }) => {
      const { data: full } = await supabase.from('departments').select('*');
      const desc = Object.fromEntries((full || []).map((d) => [d.department_id, d.description]));
      setDepts((summary || []).map((d) => ({ ...d, description: desc[d.department_id] })));
    });
    supabase.from('specializations').select('*').order('specialization_name').then(({ data }) => setSpecs(data || []));
  }, []);
  useEffect(load, [load]);

  const saveDept = async () => {
    setError('');
    const name = (editing.department_name || '').trim();
    if (name.length < 2) return setError('Department name is required.');
    const payload = { department_name: name, description: (editing.description || '').trim() || null };
    const res = editing.department_id
      ? await supabase.from('departments').update(payload).eq('department_id', editing.department_id)
      : await supabase.from('departments').insert(payload);
    if (res.error) return setError(friendlyError(res.error));
    setEditing(null);
    load();
  };

  const removeDept = async (d) => {
    if (!confirm(`Delete department "${d.department_name}"?`)) return;
    const { error } = await supabase.from('departments').delete().eq('department_id', d.department_id);
    if (error) setError(friendlyError(error));
    load();
  };

  const addSpec = async (e) => {
    e.preventDefault();
    setError('');
    if (!newSpec.trim()) return;
    const { error } = await supabase.from('specializations').insert({ specialization_name: newSpec.trim() });
    if (error) return setError(friendlyError(error));
    setNewSpec('');
    load();
  };

  const removeSpec = async (s) => {
    if (!confirm(`Delete specialization "${s.specialization_name}"?`)) return;
    const { error } = await supabase.from('specializations').delete().eq('specialization_id', s.specialization_id);
    if (error) setError(friendlyError(error));
    load();
  };

  return (
    <>
      <PageHeader title="Departments & specializations" subtitle="Organise the hospital's departments and doctor specializations.">
        <button className="btn btn-primary" onClick={() => setEditing({})}>+ Add department</button>
      </PageHeader>
      <Alert>{error}</Alert>

      <div className="two-col wide-left">
        <div className="card table-wrap">
          <h3>Departments</h3>
          {depts.length === 0 ? <Empty>No departments yet.</Empty> : (
            <table>
              <thead><tr><th>Name</th><th>Description</th><th>Doctors</th><th>Appts</th><th></th></tr></thead>
              <tbody>
                {depts.map((d) => (
                  <tr key={d.department_id}>
                    <td><strong>{d.department_name}</strong></td>
                    <td className="clip">{d.description}</td>
                    <td>{d.doctor_count}</td>
                    <td>{d.appointment_count}</td>
                    <td className="actions">
                      <button className="btn btn-sm btn-light" onClick={() => setEditing(d)}>Edit</button>
                      <button className="btn btn-sm btn-danger" onClick={() => removeDept(d)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <h3>Specializations</h3>
          <form className="inline-form" onSubmit={addSpec}>
            <input placeholder="New specialization…" value={newSpec} onChange={(e) => setNewSpec(e.target.value)} />
            <button className="btn btn-primary">Add</button>
          </form>
          <ul className="list">
            {specs.map((s) => (
              <li key={s.specialization_id}>
                <span>{s.specialization_name}</span>
                <button className="btn btn-sm btn-danger" onClick={() => removeSpec(s)}>Delete</button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {editing && (
        <Modal title={editing.department_id ? 'Edit department' : 'Add department'} onClose={() => setEditing(null)}>
          <label>Department name
            <input value={editing.department_name || ''} onChange={(e) => setEditing({ ...editing, department_name: e.target.value })} />
          </label>
          <label>Description
            <textarea rows={3} value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
          </label>
          <div className="modal-actions">
            <button className="btn btn-light" onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={saveDept}>Save</button>
          </div>
        </Modal>
      )}
    </>
  );
}
