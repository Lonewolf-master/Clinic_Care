/** Prescription API shapes (api.md INT-PHA-01/02). patientName is PHI: API responses only, never logs or events. */
export function toPrescription(row, dispenses = null) {
  return {
    prescriptionId: row.prescription_id,
    patientId: row.patient_id,
    patientName: row.patient_name,
    encounterId: row.encounter_id,
    prescribedBy: row.prescribed_by,
    prescribedAt: row.prescribed_at.toISOString(),
    status: row.status,
    items: row.items,
    receivedAt: row.received_at.toISOString(),
    ...(row.status === 'CANCELLED' ? { cancelledBy: row.cancelled_by, cancelledAt: row.cancelled_at.toISOString(), cancelReason: row.cancel_reason } : {}),
    ...(dispenses ? { dispenses: dispenses.map(toDispense) } : {}),
  };
}

export function toDispense(row) {
  return {
    dispenseId: row.dispense_id,
    drugId: row.drug_id,
    quantityRequested: row.quantity_requested,
    quantityDispensed: row.quantity_dispensed,
    batchNumber: row.batch_number,
    dispensedBy: row.dispensed_by,
    dispensedAt: row.dispensed_at.toISOString(),
  };
}

/** Distinct drug ids on the prescription, in prescription order. */
export const prescribedDrugIds = (items) => [...new Set(items.map((i) => String(i.drugId).toLowerCase()))];
