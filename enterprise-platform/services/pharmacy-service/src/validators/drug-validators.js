import { FieldErrors, notFound } from '../http/errors.js';
import { isUuid, pagination, queryBoolean } from '../http/validate.js';
import { bool, int, rejectUnknown, searchText, text } from './common.js';

const FIELDS = ['drugName', 'brandName', 'unit', 'category', 'dosageForms', 'isControlledSubstance', 'minimumStockLevel', 'isActive'];

/** POST /drugs — validation-and-errors.md "Add Drug". minimumStockLevel defaults to 0 (= no alert). */
export function validateCreateDrug(body) {
  const e = new FieldErrors();
  if (body === null || typeof body !== 'object' || Array.isArray(body)) e.add('body', 'INVALID_VALUE');
  rejectUnknown(body, FIELDS.filter((f) => f !== 'isActive'), e);
  const input = {
    drugName: text(body, 'drugName', e, { max: 200 }),
    brandName: text(body, 'brandName', e, { max: 200, required: false, nullable: true }) ?? null,
    unit: text(body, 'unit', e, { max: 50 }),
    category: text(body, 'category', e, { max: 100 }),
    dosageForms: text(body, 'dosageForms', e, { max: 200 }),
    isControlledSubstance: bool(body, 'isControlledSubstance', e),
    minimumStockLevel: int(body, 'minimumStockLevel', e, { min: 0, required: false, messageKey: 'NON_NEGATIVE_INTEGER' }) ?? 0,
  };
  e.throwIfAny();
  return input;
}

/** PATCH /drugs/{id} — any formulary field; at least one. */
export function validateUpdateDrug(params, body) {
  if (!isUuid(params.id)) throw notFound('DRUG_NOT_FOUND');
  const e = new FieldErrors();
  rejectUnknown(body, FIELDS, e);
  const has = (k) => body && Object.prototype.hasOwnProperty.call(body, k);
  if (!FIELDS.some(has)) e.add('body', 'NOTHING_TO_UPDATE');
  const changes = {};
  const set = (k, v) => { if (has(k) && v !== undefined) changes[k] = v; };
  set('drugName', has('drugName') ? text(body, 'drugName', e, { max: 200 }) : undefined);
  if (has('brandName')) {
    const v = text(body, 'brandName', e, { max: 200, required: false, nullable: true });
    if (v !== undefined || body.brandName === null) changes.brandName = v ?? null;
  }
  set('unit', has('unit') ? text(body, 'unit', e, { max: 50 }) : undefined);
  set('category', has('category') ? text(body, 'category', e, { max: 100 }) : undefined);
  set('dosageForms', has('dosageForms') ? text(body, 'dosageForms', e, { max: 200 }) : undefined);
  set('isControlledSubstance', has('isControlledSubstance') ? bool(body, 'isControlledSubstance', e) : undefined);
  set('minimumStockLevel', has('minimumStockLevel') ? int(body, 'minimumStockLevel', e, { min: 0, messageKey: 'NON_NEGATIVE_INTEGER' }) : undefined);
  set('isActive', has('isActive') ? bool(body, 'isActive', e) : undefined);
  e.throwIfAny();
  return { drugId: params.id.toLowerCase(), changes };
}

export function validateDrugId(params) {
  if (!isUuid(params.id)) throw notFound('DRUG_NOT_FOUND');
  return params.id.toLowerCase();
}

export function validateListDrugs(query) {
  const e = new FieldErrors();
  const { page, pageSize } = pagination(query, e);
  const out = {
    page, pageSize,
    search: searchText(query, 'search', e),
    category: searchText(query, 'category', e),
    isActive: queryBoolean(query.isActive, 'isActive', e),
  };
  e.throwIfAny();
  return out;
}
