const scalarFields = {
  client: "Client name", dob: "Date of birth", year: "Planning year", retAge: "Retirement age",
  retTill: "Life expectancy", preInfl: "Pre-retirement inflation", postInfl: "Post-retirement inflation",
  postROI: "Post-retirement return", mexp: "Monthly expenses", mincome: "Monthly income",
  incMult: "Income multiplier", expMult: "Expense multiplier", loanSipPct: "Loan SIP return",
  recTerm: "Recommended term cover", termPrem: "Term premium", recHealth: "Recommended health cover",
  healthPrem: "Health premium", emi: "Monthly EMI", exLife: "Existing life cover",
  exHealth: "Existing health cover", healthNeed: "Health cover needed", gapFillROI: "Gap SIP return",
  usePhasedExp: "Use phased expenses", goalBasis: "Goal valuation basis",
  ai7: "Asset income return", al7: "Asset liquidity return", ao7: "Asset own return", ar7: "Asset retirement return",
  ao13: "Own portfolio amount", ar13: "Retirement portfolio amount", ao32: "Own investment",
  ar32: "Retirement investment", al32: "Liquidity investment", ai35: "Income allocation return",
  al35: "Liquidity allocation return", ao35: "Own allocation return", ar35: "Retirement allocation return",
  ao36: "Own allocation amount", ar36: "Retirement allocation amount",
};

const tables = [
  ["goals", "Goals", 10, { name: "Name", start: "Start year", end: "End year", amt: "Amount", freq: "Frequency" }],
  ["assets", "Assets", 11, { name: "Name", cls: "Asset class", roi: "Return", amt: "Amount" }],
  ["sips", "SIPs", 7, { name: "Name", from: "Start year", to: "End year", roi: "Return", amt: "Amount", incr: "Increase" }],
  ["lumps", "Lump sums", 7, { name: "Name", from: "Start year", to: "End year", roi: "Return", amt: "Amount", incr: "Increase" }],
  ["loans", "Loans", 6, { name: "Name", amt: "Amount", till: "End year", rate: "Rate", sipStatus: "Loan SIP" }],
  ["expRanges", "Phased expenses", 1, { fromYr: "From year", toYr: "To year", amt: "Amount" }],
];

export function fieldGroups(plan) {
  return [
    { label: "Planner inputs", fields: Object.entries(scalarFields) },
    { label: "Scenario sliders", fields: [
      ["scenIn.a_pre", "Return before retirement"],
      ["scenIn.a_post", "Return after retirement"],
      ["scenIn.lr_sip", "Reduction in SIP and lump sum returns"],
      ["scenIn.a_ipre", "Inflation before retirement"],
      ["scenIn.a_ipost", "Inflation after retirement"],
    ] },
    ...tables.map(([key, label, defaultRows, columns]) => ({
      label,
      fields: Array.from({ length: Math.max(defaultRows, plan?.S?.[key]?.length ?? 0) }, (_, index) =>
        Object.entries(columns).map(([column, name]) => [`${key}.${index}.${column}`, `${index + 1} · ${name}`])
      ).flat(),
    })),
    { label: "Insurance goals", fields: Array.from({ length: 10 }, (_, i) => [`insInclude.${i}`, `Include goal ${i + 1}`]) },
  ];
}

export function selectedEdits(data, allowed) {
  const paths = new Set(fieldGroups(data).flatMap(group => group.fields.map(([key]) => key)));
  const edits = {};
  for (const key of allowed) {
    if (!paths.has(key)) continue;
    const value = key.split(".").reduce((node, part) => node?.[part], data.S);
    if (value !== undefined && (value === null || ["string", "number", "boolean"].includes(typeof value))) {
      edits[key] = value;
    }
  }
  return edits;
}

export function planWithEdits(plan, name, edits) {
  if (!edits || Object.keys(edits).length === 0) return plan;
  return { ...(plan || { S: { client: name } }), fieldEdits: edits };
}

