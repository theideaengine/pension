/** A saved German pension as the gap calculator's prefill reads it. */
export interface SavedGermanPension {
  name: string;
  calculatedMonthlyPension: unknown;
  plannedRetirementAge: unknown;
  regelaltersgrenze: unknown;
}

/**
 * The income source for the German pension. Every save of the calculator adds a record, so only one counts:
 * the newest calculated one (the list comes newest first). It starts at the planned age, else at the
 * record's own standard age.
 */
export function germanPrefill(records: readonly SavedGermanPension[]) {
  const p = records.find((r) => r.calculatedMonthlyPension);
  if (!p) return null;
  return {
    name: p.name,
    amount: String(Number(p.calculatedMonthlyPension)),
    startAge: String(Number(p.plannedRetirementAge ?? p.regelaltersgrenze ?? 65)),
  };
}
