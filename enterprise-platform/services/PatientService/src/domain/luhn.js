// WHAT: Calculates and validates Luhn check digits.
// COVERS: identifier integrity, OD-01
// USES: no external modules
export function checkDigit(payload) {
  if (!/^\d+$/.test(payload)) throw new TypeError('Luhn input must contain digits only');
  let sum = 0;
  for (let index = payload.length - 1, position = 0; index >= 0; index -= 1, position += 1) {
    let digit = Number(payload[index]);
    if (position % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return String((10 - (sum % 10)) % 10);
}
export function validate(value) {
  if (!/^\d+$/.test(value)) throw new TypeError('Luhn input must contain digits only');
  return Number(value.at(-1)) === Number(checkDigit(value.slice(0, -1)));
}
