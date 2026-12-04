// WHAT: Normalizes names and Cameroon telephone numbers.
// COVERS: duplicate detection and search normalization
// USES: JavaScript Unicode normalization
export function normalizeName(value = '') {
  return String(value).trim().replace(/\s+/gu, ' ').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}
export function normalizePhone(value = '') {
  let digits = String(value).trim().replace(/[ \-.()]/gu, '');
  if (digits.startsWith('+237')) digits = digits.slice(4);
  else if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237') && digits.length === 12) digits = digits.slice(3);
  if (!/^[62]\d{8}$/.test(digits)) return null;
  return digits;
}
export function normalizeNameText(firstName, lastName) {
  return normalizeName(`${firstName} ${lastName}`);
}
