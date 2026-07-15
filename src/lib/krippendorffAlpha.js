function normalizeValue(value) {
  if (value === null || value === undefined) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function computeKrippendorffAlpha(units, labelKey) {
  if (!units || units.length === 0) return null;

  let observedPairs = 0;
  let observedDisagreements = 0;
  const allValues = [];

  for (const unit of units) {
    const values = (unit?.values || [])
      .map((entry) => normalizeValue(entry?.[labelKey]))
      .filter((value) => value !== null);

    if (values.length < 2) continue;

    for (let i = 0; i < values.length; i += 1) {
      for (let j = i + 1; j < values.length; j += 1) {
        observedPairs += 1;
        if (values[i] !== values[j]) observedDisagreements += 1;
      }
    }
    allValues.push(...values);
  }

  if (observedPairs === 0 || allValues.length <= 1) return null;

  let expectedPairs = 0;
  let expectedDisagreements = 0;
  for (let i = 0; i < allValues.length; i += 1) {
    for (let j = i + 1; j < allValues.length; j += 1) {
      expectedPairs += 1;
      if (allValues[i] !== allValues[j]) expectedDisagreements += 1;
    }
  }

  if (expectedPairs === 0 || expectedDisagreements === 0) return null;

  const observed = observedDisagreements / observedPairs;
  const expected = expectedDisagreements / expectedPairs;
  const alpha = 1 - observed / expected;
  return Number.isFinite(alpha) ? Number(alpha.toFixed(4)) : null;
}

export function computeReliabilitySummary(units, labelKeys) {
  const summary = {};
  labelKeys.forEach((labelKey) => {
    summary[labelKey] = computeKrippendorffAlpha(units, labelKey);
  });

  const overallUnits = [];
  for (const unit of units || []) {
    for (const labelKey of labelKeys || []) {
      overallUnits.push({
        values: (unit?.values || []).map((entry) => ({
          value: normalizeValue(entry?.[labelKey]) ?? 0,
        })),
      });
    }
  }
  summary.overall = computeKrippendorffAlpha(overallUnits, "value");

  return summary;
}