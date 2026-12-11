import { fieldGroups } from "../lib/fieldPermissions";

// Shared form for single and bulk links. Same options everywhere.
export const EXPIRY_OPTIONS = [
  ["Never (no time limit)", ""],
  ["1 hour", "1"],
  ["6 hours", "6"],
  ["24 hours", "24"],
  ["3 days", "72"],
  ["7 days", "168"],
  ["Custom date and time", "custom"],
];

export function Deadline({ value, onChange }) {
  return <label>Deadline ({Intl.DateTimeFormat().resolvedOptions().timeZone})
    <input type="datetime-local" required value={value || ""} onChange={event => onChange(event.target.value)} />
  </label>;
}

export function LinkSettings({ value, onChange, expiryOptions, plan }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <div className="settings">
      <label>Expires after
        <select value={value.expiresHours} onChange={(e) => set("expiresHours", e.target.value)}>
          {expiryOptions.map(([label, v]) => <option key={label} value={v}>{label}</option>)}
        </select>
      </label>
      {value.expiresHours === "custom" && <Deadline value={value.deadline} onChange={deadline => set("deadline", deadline)} />}
      <label>PDF limit (blank = unlimited)
        <input type="number" min="1" value={value.maxPdfs} onChange={(e) => set("maxPdfs", e.target.value)} />
      </label>
      <FieldPermissions plan={plan} allowed={value.fields} onChange={(fields) => set("fields", fields)} />
    </div>
  );
}

export function FieldPermissions({ plan, allowed = [], onChange }) {
  const groups = fieldGroups(plan);
  const keys = groups.flatMap(group => group.fields.map(([key]) => key));
  const selectedCount = keys.filter(key => allowed.includes(key)).length;
  const toggle = (key, checked) => onChange(checked ? [...allowed, key] : allowed.filter((item) => item !== key));
  return (
    <fieldset className="field-permissions">
      <legend>Fields the recipient may edit</legend>
      <p className="muted small">Unchecked fields are read-only.</p>
      <div className="row">
        <button type="button" onClick={() => onChange(keys)}>Select all</button>
        <button type="button" onClick={() => onChange(keys.filter(key => key !== "client"))}>Select all except Client name</button>
        <button type="button" onClick={() => onChange([])}>Clear selection</button>
      </div>
      <p className="muted small" role="status">{selectedCount} of {keys.length} fields selected across all sections.</p>
      {groups.map(({ label, fields }) => (
        <details key={label} open={label === "Planner inputs" ? true : undefined}>
          <summary>{label} ({fields.filter(([key]) => allowed.includes(key)).length} selected)</summary>
          <div className="grid-list">
            {fields.map(([key, name]) => (
              <label key={key} className="check">
                <input type="checkbox" checked={allowed.includes(key)} onChange={(event) => toggle(key, event.target.checked)} />
                {name}
              </label>
            ))}
          </div>
        </details>
      ))}
    </fieldset>
  );
}
