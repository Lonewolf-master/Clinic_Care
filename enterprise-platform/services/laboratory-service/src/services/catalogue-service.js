import { withTransaction } from '../db/pool.js';
import { enqueueAudit } from '../events/outbox.js';
import { FieldErrors, duplicate, notFound } from '../http/errors.js';
import { toTest } from '../models/test.js';
import { findTest, insertTest, listTests as listTestRows, updateTest as updateTestRow } from '../repositories/test-repository.js';

const UNIQUE_VIOLATION = '23505';
const asDuplicate = (err) => {
  if (err.code === UNIQUE_VIOLATION) throw duplicate('DUPLICATE_TEST_CODE');
  throw err;
};

/** low < high and a unit whenever a bound is set, checked on the merged entry (an update may send one field). */
function checkRange({ referenceRangeLow: low, referenceRangeHigh: high, referenceRangeUnit: unit }) {
  const e = new FieldErrors();
  if (low !== null && low !== undefined && high !== null && high !== undefined && !(low < high)) e.add('referenceRangeHigh', 'RANGE_ORDER');
  if ((low ?? high) !== null && (low ?? high) !== undefined && !unit) e.add('referenceRangeUnit', 'RANGE_UNIT_REQUIRED');
  e.throwIfAny();
}

/** POST /test-catalogue — FR-LAB-06, ADMIN. Audit TEST_CREATED. */
export async function createTest({ pool }, input, actor) {
  checkRange(input);
  return withTransaction(pool, async (client) => {
    const row = await insertTest(client, input, actor.userId);
    await enqueueAudit(client, { actor, action: 'TEST_CREATED', resourceType: 'LAB_TEST', resourceId: row.test_id, details: { testCode: row.test_code } });
    return toTest(row);
  }).catch(asDuplicate);
}

/**
 * PUT /test-catalogue/{id} — change any field (also isActive, to reactivate). Requests already
 * received keep the reference range they were created with (OD-LAB-003 snapshot), so a range
 * change only affects new requests.
 */
export async function updateTest({ pool }, testId, changes, actor) {
  return withTransaction(pool, async (client) => {
    const before = await findTest(client, testId, { forUpdate: true });
    if (!before) throw notFound('TEST_NOT_FOUND');
    checkRange({ ...toTest(before), ...changes });
    const row = await updateTestRow(client, testId, changes, actor.userId);
    const action = changes.isActive === false && before.is_active ? 'TEST_DEACTIVATED'
      : changes.isActive === true && !before.is_active ? 'TEST_REACTIVATED' : 'TEST_UPDATED';
    await enqueueAudit(client, { actor, action, resourceType: 'LAB_TEST', resourceId: testId, details: { fields: Object.keys(changes) } });
    return toTest(row);
  }).catch(asDuplicate);
}

export const deactivateTest = (deps, testId, actor) => updateTest(deps, testId, { isActive: false }, actor);

export async function getTest({ pool }, testId) {
  const row = await findTest(pool, testId);
  if (!row) throw notFound('TEST_NOT_FOUND');
  return toTest(row);
}

export async function listTests({ pool }, query) {
  const { rows, total } = await listTestRows(pool, query);
  return { items: rows.map(toTest), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
}
