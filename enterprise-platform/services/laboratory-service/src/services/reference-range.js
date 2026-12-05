/**
 * FR-LAB-03 / SRS-ERR-06: classify a result against the request's reference range snapshot.
 * Only a value that starts with a number is compared ("13.5 g/dL", "<0.5"); categorical or free-text
 * results and tests without a range are NOT_APPLICABLE. One range per test (OD-LAB-007).
 */
export function classifyResult(resultValue, { low, high }) {
  if (resultValue === null || resultValue === undefined || (low === null && high === null)) return 'NOT_APPLICABLE';
  const match = /^\s*[<>]?=?\s*(-?\d+(?:[.,]\d+)?)/.exec(resultValue);
  if (!match) return 'NOT_APPLICABLE';
  const value = Number(match[1].replace(',', '.'));
  if (low !== null && value < low) return 'CRITICAL_LOW';
  if (high !== null && value > high) return 'CRITICAL_HIGH';
  return 'NORMAL';
}

export const isOutOfRange = (flag) => flag === 'CRITICAL_LOW' || flag === 'CRITICAL_HIGH';
