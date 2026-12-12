// WHAT: Fetches and merges downstream clinical history without storing it.
// COVERS: CMP-PAT-019, OPEN(DEC-PAT-08, DEC-PAT-09, DEC-PAT-15)
// USES: history provider port and role policy
import { AppError } from '../domain/errors.js';
import { historyCategories } from '../config/role-policy.js';

export function createHistoryService({ historyProvider, patientService }) {
  return {
    async get(patientId, query, actor) {
      const allowed = historyCategories(actor.role);
      if (!allowed.length) throw new AppError('ERR_FORBIDDEN', 'You may not view patient history.');
      await patientService.get(patientId, actor);
      const requested = query.category ? [query.category] : allowed;
      if (requested.some((category) => !allowed.includes(category))) throw new AppError('ERR_FORBIDDEN', 'You may not view this history category.');
      const categories = ['ENCOUNTER', 'LAB_RESULT', 'PRESCRIPTION', 'PAYMENT'].filter((item) => requested.includes(item));
      const results = await Promise.all(categories.map(async (category) => ({
        category,
        items: await historyProvider.getHistory(patientId, category),
      })));
      for (const result of results) {
        if (result.items !== null && !Array.isArray(result.items)) {
          throw new TypeError(`History provider returned an invalid result for ${result.category}`);
        }
      }
      const unavailableCategories = results.filter((result) => result.items === null).map((result) => result.category);
      const items = results.flatMap((result) => result.items ?? []);
      items.sort((a, b) => (query.sort === 'asc' ? 1 : -1) * (new Date(a.occurredAt) - new Date(b.occurredAt)));
      const page = Math.max(1, Number(query.page) || 1);
      const pageSize = Math.max(1, Math.min(100, Number(query.pageSize) || 20));
      await patientService.audit('HISTORY_VIEW', actor, patientId);
      return { items: items.slice((page - 1) * pageSize, page * pageSize), total: items.length, page, pageSize, unavailableCategories };
    }
  };
}
