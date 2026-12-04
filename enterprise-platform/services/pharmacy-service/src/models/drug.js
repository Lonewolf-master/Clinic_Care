/** API shapes (data-model.md). Persistence rows → JSON; no HTTP logic here. */
export const isLowStock = (currentStock, minimumStockLevel) => minimumStockLevel > 0 && currentStock <= minimumStockLevel;

export function toDrug(row) {
  return {
    drugId: row.drug_id,
    drugName: row.drug_name,
    brandName: row.brand_name,
    unit: row.unit,
    category: row.category,
    dosageForms: row.dosage_forms,
    isControlledSubstance: row.is_controlled_substance,
    minimumStockLevel: row.minimum_stock_level,
    isActive: row.is_active,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function toInventoryItem(row) {
  return {
    drugId: row.drug_id,
    drugName: row.drug_name,
    brandName: row.brand_name,
    unit: row.unit,
    category: row.category,
    currentStock: row.current_stock,
    minimumStockLevel: row.minimum_stock_level,
    isLowStock: isLowStock(row.current_stock, row.minimum_stock_level),
    isActive: row.is_active,
    isControlledSubstance: row.is_controlled_substance,
  };
}

export function toMovement(row) {
  return {
    movementId: row.movement_id,
    drugId: row.drug_id,
    movementType: row.movement_type,
    quantity: row.quantity,
    stockAfter: row.stock_after,
    reason: row.reason,
    batchNumber: row.batch_number,
    userId: row.user_id,
    movedAt: row.moved_at.toISOString(),
    referenceId: row.reference_id,
  };
}
