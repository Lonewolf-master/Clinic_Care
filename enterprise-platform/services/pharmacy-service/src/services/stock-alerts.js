import { enqueueEvent } from '../events/outbox.js';
import { isLowStock } from '../models/drug.js';

/**
 * FR-PHA-04 / SM-PHA-04: re-evaluated after every stock movement and threshold change. The alert
 * (pharmacy.stock.low.v1, PHI-free) is raised when a drug ENTERS the low-stock state, not on every
 * later movement while it stays low, so staff are not flooded (recorded in open-decisions.md).
 * A threshold of 0 means "no alert" (FR-PHA-06). Delivery and acknowledgement belong to the
 * Notification Service.
 */
export async function evaluateLowStock(client, { drug, stockBefore, stockAfter, minimumBefore = drug.minimum_stock_level, correlationId }) {
  const wasLow = isLowStock(stockBefore, minimumBefore);
  const nowLow = isLowStock(stockAfter, drug.minimum_stock_level);
  if (!nowLow || wasLow || !drug.is_active) return false;
  await enqueueEvent(client, {
    eventType: 'pharmacy.stock.low.v1',
    correlationId,
    payload: {
      drugId: drug.drug_id, drugName: drug.drug_name, currentStock: stockAfter,
      minimumStockLevel: drug.minimum_stock_level, alertSentTo: ['PHARMACY', 'ADMIN'],
    },
  });
  return true;
}
