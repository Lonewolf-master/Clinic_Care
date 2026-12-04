const num = (v) => (v === null || v === undefined ? null : Number(v));

/** TestCatalogue API shape (FR-LAB-06). */
export function toTest(row) {
  return {
    testId: row.test_id,
    testCode: row.test_code,
    testName: row.test_name,
    specimenType: row.specimen_type,
    turnaroundTimeMinutes: row.turnaround_time_min,
    referenceRangeLow: num(row.ref_range_low),
    referenceRangeHigh: num(row.ref_range_high),
    referenceRangeUnit: row.ref_range_unit,
    referenceRangeBySex: row.ref_range_by_sex,
    referenceRangeByAge: row.ref_range_by_age,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export { num };
