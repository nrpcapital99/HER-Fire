import { fieldGroups } from "../lib/fieldPermissions";

// Shared form for single and bulk links. Same options everywhere.
export const EXPIRY_OPTIONS = [
  ["Never (no time limit)", ""],
  ["1 hour", "1"],
  ["6 hours", "6"],
  ["24 hours", "24"],
  ["3 days", "72"],
  ["7 days", "168"],
];

export function LinkSettings({ value, onChange, expiryOptions, plan }) {
  const set = (k, v) => onChange({ ...value, [k]: v });
  return (
    <div className="settings">
      <label>Expires after
        <select value={value.expiresHours} onChange={(e) => set("expiresHours", e.target.value)}>
          {expiryOptions.map(([label, v]) => <option key={label} value={v}>{label}</option>)}
        </select>
      </label>
      <label>PDF limit (blank = unlimited)
        <input type="number" min="1" value={value.maxPdfs} onChange={(e) => set("maxPdfs", e.target.value)} />
      </label>
      <FieldPermissions plan={plan} allowed={value.fields} onChange={(fields) => set("fields", fields)} />
    </div>
  );
}

export function FieldPermissions({ plan, allowed = [], onChange }) {
  const toggle = (key, checked) => onChange(checked ? [...allowed, key] : allowed.filter((item) => item !== key));
  return (
    <fieldset className="field-permissions">
      <legend>Fields the recipient may edit</legend>
      <p className="muted small">Unchecked fields are read-only.</p>
      {fieldGroups(plan).map(({ label, fields }) => (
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
