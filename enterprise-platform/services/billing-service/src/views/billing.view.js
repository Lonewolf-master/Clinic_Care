const escapeHtml = (value) => String(value)
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

const formatXaf = (value) => String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

export function toInvoiceSummary(invoice) {
  return {
    invoiceId: invoice.invoiceId,
    invoiceNumber: invoice.invoiceNumber,
    patientId: invoice.patientId,
    status: invoice.status,
    subtotalXaf: String(invoice.subtotalXaf),
    discountXaf: String(invoice.discountXaf),
    netTotalXaf: String(invoice.netTotalXaf),
    amountPaidXaf: String(invoice.amountPaidXaf),
    balanceDueXaf: String(invoice.balanceDueXaf),
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
  };
}

export function toInvoiceDetail(invoice) {
  return {
    ...toInvoiceSummary(invoice),
    encounterId: invoice.encounterId,
    lineItems: invoice.lineItems.map((item) => ({
      lineItemId: item.lineItemId,
      category: item.category,
      description: item.description,
      quantity: item.quantity,
      unitPriceXaf: String(item.unitPriceXaf),
      lineTotalXaf: String(item.lineTotalXaf),
      createdAt: item.createdAt,
    })),
    payments: invoice.payments.map((payment) => ({
      paymentId: payment.paymentId,
      receiptNumber: payment.receiptNumber,
      amountXaf: String(payment.amountXaf),
      paymentMethod: payment.paymentMethod,
      externalRef: payment.externalRef,
      collectedBy: payment.collectedBy,
      paidAt: payment.paidAt,
    })),
  };
}

export function renderReceiptHtml({ clinicName, invoice, payment }) {
  const items = invoice.lineItems.map((item) => (
    `<tr><td>${escapeHtml(item.description)}</td><td>${item.quantity}</td><td>${escapeHtml(formatXaf(item.lineTotalXaf))}</td></tr>`
  )).join('');

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Receipt ${escapeHtml(payment.receiptNumber)}</title>
<style>@page{size:80mm auto;margin:4mm}body{font:12px sans-serif;max-width:72mm;margin:auto}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:3px 0;border-bottom:1px solid #ccc}.total{text-align:right}</style>
</head>
<body><header><h1>${escapeHtml(clinicName)}</h1><p>Payment receipt</p></header>
<p>Receipt: ${escapeHtml(payment.receiptNumber)}<br>Invoice: ${escapeHtml(invoice.invoiceNumber)}<br>Patient ID: ${escapeHtml(invoice.patientId)}</p>
<table><thead><tr><th>Item</th><th>Qty</th><th>XAF</th></tr></thead><tbody>${items}</tbody></table>
<p>Paid: ${escapeHtml(formatXaf(payment.amountXaf))} XAF<br>Balance due: ${escapeHtml(formatXaf(invoice.balanceDueXaf))} XAF<br>Method: ${escapeHtml(payment.paymentMethod)}<br>Cashier ID: ${escapeHtml(payment.collectedBy)}</p>
<p>Time: ${escapeHtml(payment.paidAt)}</p></body></html>`;
}
