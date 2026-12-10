// Shared form for single and bulk links. Same options everywhere.
export const EXPIRY_OPTIONS = [
  ["Never (no time limit)", ""],
  ["1 hour", "1"],
  ["6 hours", "6"],
  ["24 hours", "24"],
  ["3 days", "72"],
  ["7 days", "168"],
];

export function LinkSettings({ value, onChange, expiryOptions }) {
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
      <fieldset>
        <legend>Recipient may edit</legend>
        <label className="check"><input type="checkbox" checked={value.editName} onChange={(e) => set("editName", e.target.checked)} /> Client name</label>
        <label className="check"><input type="checkbox" checked={value.editInputs} onChange={(e) => set("editInputs", e.target.checked)} /> All plan inputs</label>
        <p className="muted small">Leave both off for a view-only link.</p>
      </fieldset>
    </div>
  );
}
