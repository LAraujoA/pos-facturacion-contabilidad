/**
 * Motor Contable — Comercial Perla de Oriente S.A. de C.V.
 * Partida Doble, Inventario Perpetuo, Mayorización (Cuentas T),
 * Asientos de Apertura/Cierre y Liquidación F-07 (NIIF para PYMES - El Salvador).
 */

import { roundCurrency } from './billing.js';

export const CHART_OF_ACCOUNTS = {
  CASH: {
    code: '1101',
    name: 'Efectivo y Equivalentes de Efectivo',
    subCode: '110101',
    subName: 'Caja General - Terminal POS 01',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  BANK_CARDS: {
    code: '1101',
    name: 'Efectivo y Equivalentes de Efectivo',
    subCode: '110102',
    subName: 'Bancos / Pasarela de Tarjetas POS',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  RECEIVABLE: {
    code: '1102',
    name: 'Cuentas y Documentos por Cobrar',
    subCode: '110201',
    subName: 'Clientes Nacionales - Crédito Comercial',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  IVA_CREDIT: {
    code: '1105',
    name: 'Pagos a Cuenta y Retenciones de Impuesto',
    subCode: '110501',
    subName: 'IVA Crédito Fiscal (13%)',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  IVA_REMANENT: {
    code: '1105',
    name: 'Pagos a Cuenta y Retenciones de Impuesto',
    subCode: '110502',
    subName: 'Remanente de Crédito Fiscal IVA',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  RETENTION_ASSET: {
    code: '1105',
    name: 'Pagos a Cuenta y Retenciones de Impuesto',
    subCode: '110503',
    subName: 'Anticipo IVA Retenido 1% (Gran Contribuyente)',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  INVENTORY: {
    code: '1201',
    name: 'Inventarios',
    subCode: '120101',
    subName: 'Inventario de Mercaderías (Bodega San Miguel)',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  SUPPLIERS: {
    code: '2011',
    name: 'Cuentas y Documentos por Pagar',
    subCode: '201101',
    subName: 'Proveedores Nacionales',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  ISR_WITHHOLDING_PAYABLE: {
    code: '2106',
    name: 'Retenciones por Pagar',
    subCode: '210601',
    subName: 'Retención ISR 10% Servicios Profesionales',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  IVA_DEBIT: {
    code: '2107',
    name: 'Impuestos por Pagar',
    subCode: '210701',
    subName: 'Débito Fiscal IVA (13%)',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  IVA_NET_PAYABLE: {
    code: '2107',
    name: 'Impuestos por Pagar',
    subCode: '210702',
    subName: 'IVA Neto Liquidado por Pagar (F-07)',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  SHARE_CAPITAL: {
    code: '3101',
    name: 'Capital Contable',
    subCode: '310101',
    subName: 'Capital Social Suscrito y Pagado',
    type: 'PATRIMONIO',
    normalBalance: 'ACREEDOR'
  },
  RETAINED_EARNINGS: {
    code: '3102',
    name: 'Resultados del Ejercicio',
    subCode: '310201',
    subName: 'Utilidad (o Pérdida) Neta del Ejercicio',
    type: 'PATRIMONIO',
    normalBalance: 'ACREEDOR'
  },
  SALES_REVENUE: {
    code: '5101',
    name: 'Ingresos por Actividades Ordinarias',
    subCode: '510101',
    subName: 'Ventas de Mercaderías (Muebles y Electrodomésticos)',
    type: 'INGRESOS',
    normalBalance: 'ACREEDOR'
  },
  COST_OF_SALES: {
    code: '6101',
    name: 'Costo de Ventas',
    subCode: '610101',
    subName: 'Costo de Mercaderías Vendidas',
    type: 'COSTOS',
    normalBalance: 'DEUDOR'
  },
  ADMIN_EXPENSES: {
    code: '7101',
    name: 'Gastos de Administración',
    subCode: '710101',
    subName: 'Gastos Generales de Administración',
    type: 'GASTOS',
    normalBalance: 'DEUDOR'
  },
  SALES_EXPENSES: {
    code: '7102',
    name: 'Gastos de Ventas',
    subCode: '710201',
    subName: 'Gastos de Distribución y Mercadeo',
    type: 'GASTOS',
    normalBalance: 'DEUDOR'
  }
};

const ACCOUNT_CLASSIFICATION = Object.values(CHART_OF_ACCOUNTS).reduce((map, acc) => {
  map[`${acc.code}|${acc.subCode}`] = { type: acc.type, normalBalance: acc.normalBalance };
  return map;
}, {
  '1101|110100': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1501|150101': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1501|150102': { type: 'ACTIVO', normalBalance: 'ACREEDOR' },
  '2110|211001': { type: 'PASIVO', normalBalance: 'ACREEDOR' },
  '3104|310401': { type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  '5101|510102': { type: 'INGRESOS', normalBalance: 'DEUDOR' },
  '7102|710101': { type: 'GASTOS', normalBalance: 'DEUDOR' }
});

function classifyAccount(row = {}) {
  const code = String(row.code || '');
  const subCode = String(row.subCode || '');
  const key = `${code}|${subCode}`;

  if (ACCOUNT_CLASSIFICATION[key]) return ACCOUNT_CLASSIFICATION[key];
  if (row.type) return { type: row.type, normalBalance: row.normalBalance || 'DEUDOR' };

  const firstDigit = code.charAt(0);
  if (firstDigit === '1') return { type: 'ACTIVO', normalBalance: 'DEUDOR' };
  if (firstDigit === '2') return { type: 'PASIVO', normalBalance: 'ACREEDOR' };
  if (firstDigit === '3') return { type: 'PATRIMONIO', normalBalance: 'ACREEDOR' };
  if (firstDigit === '4' || firstDigit === '5') return { type: 'INGRESOS', normalBalance: 'ACREEDOR' };
  if (firstDigit === '6') return { type: 'COSTOS', normalBalance: 'DEUDOR' };
  return { type: 'GASTOS', normalBalance: 'DEUDOR' };
}

/**
 * Plan de cuentas del Libro Mayor (esquemas T) de Comercial Perla de Oriente.
 * Respeta el orden y la numeración del libro mayor de la empresa.
 * La cuenta 1101|110100 es un resumen de Caja (110101) y Bancos (110102),
 * por eso no recibe asientos propios: consolida ambas subcuentas.
 */
export const LIBRO_MAYOR_CHART = [
  { numero: 1, code: '1101', subCode: '110100', name: 'Efectivo y equivalentes', subName: 'Resumen de caja y bancos', type: 'ACTIVO', normalBalance: 'DEUDOR', incluye: ['110101', '110102'], excluirTotales: true },
  { numero: 2, code: '1102', subCode: '110201', name: 'Cuentas por cobrar', subName: 'Clientes nacionales', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 3, code: '1201', subCode: '120101', name: 'Inventarios', subName: 'Mercaderías', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 4, code: '1105', subCode: '110501', name: 'IVA crédito fiscal', subName: 'Impuesto pagado en compras', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 5, code: '1105', subCode: '110502', name: 'Remanente IVA crédito fiscal', subName: 'Saldo a favor del contribuyente', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 6, code: '1501', subCode: '150101', name: 'Propiedad, planta y equipo', subName: 'Activo fijo', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 7, code: '2011', subCode: '201101', name: 'Cuentas por pagar', subName: 'Proveedores nacionales', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 8, code: '2107', subCode: '210701', name: 'IVA débito fiscal', subName: 'Impuesto cobrado en ventas', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 9, code: '3101', subCode: '310101', name: 'Capital', subName: 'Capital social', type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  { numero: 10, code: '5101', subCode: '510101', name: 'Ventas', subName: 'Ingresos por mercaderías', type: 'INGRESOS', normalBalance: 'ACREEDOR' },
  { numero: 11, code: '5101', subCode: '510102', name: 'Devoluciones sobre ventas', subName: 'Descuentos y devoluciones', type: 'INGRESOS', normalBalance: 'DEUDOR' },
  { numero: 12, code: '6101', subCode: '610101', name: 'Costo de ventas', subName: 'Costo de mercaderías vendidas', type: 'COSTOS', normalBalance: 'DEUDOR' },
  { numero: 13, code: '1101', subCode: '110101', name: 'Caja', subName: 'Caja general - terminal POS 01', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 14, code: '1101', subCode: '110102', name: 'Bancos', subName: 'Bancos / pasarela de tarjetas', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 15, code: '7101', subCode: '710101', name: 'Gastos de administración', subName: 'Gastos generales', type: 'GASTOS', normalBalance: 'DEUDOR' },
  { numero: 16, code: '7102', subCode: '710201', name: 'Gastos de ventas', subName: 'Gastos comerciales', type: 'GASTOS', normalBalance: 'DEUDOR', incluye: ['710201', '710101'] },
  { numero: 17, code: '2106', subCode: '210601', name: 'Retenciones por pagar', subName: 'Retención ISR 10% servicios', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 18, code: '2110', subCode: '211001', name: 'Obligaciones laborales por pagar', subName: 'Sueldos y prestaciones', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 19, code: '3104', subCode: '310401', name: 'Pérdidas y ganancias', subName: 'Cuenta de cierre', type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  { numero: 20, code: '1105', subCode: '110503', name: 'Impuestos pagados por anticipado', subName: 'Anticipo de impuestos', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 21, code: '1501', subCode: '150102', name: 'Depreciación acumulada', subName: 'Cuenta contraactivo', type: 'ACTIVO', normalBalance: 'ACREEDOR' },
  { numero: 22, code: '2107', subCode: '210702', name: 'Impuestos por pagar', subName: 'IVA neto liquidado (F-07)', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 23, code: '3102', subCode: '310201', name: 'Utilidad del ejercicio', subName: 'Resultado del periodo', type: 'PATRIMONIO', normalBalance: 'ACREEDOR' }
];

function makeRow(account, debit = 0, credit = 0, customSubName = null) {
  return {
    code: account.code,
    accountName: account.name,
    subCode: account.subCode,
    subName: customSubName || account.subName,
    debit: roundCurrency(debit),
    credit: roundCurrency(credit)
  };
}

function finalizeEntry({ entryNumber, timestamp, voucherNumber, docType, customerLabel, paymentMethod, glosa, rows }) {
  const cleanRows = rows.filter(r => r.debit > 0 || r.credit > 0);
  const totalDebit = roundCurrency(cleanRows.reduce((acc, r) => acc + r.debit, 0));
  const totalCredit = roundCurrency(cleanRows.reduce((acc, r) => acc + r.credit, 0));
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.009;

  return {
    id: `entry-${entryNumber}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    entryNumber,
    timestamp: timestamp || new Date().toISOString(),
    voucherNumber: voucherNumber || '',
    docType: docType || 'CONTABLE',
    customerLabel: customerLabel || 'Operación Interna',
    paymentMethod: paymentMethod || 'cash',
    rows: cleanRows,
    totalDebit,
    totalCredit,
    isBalanced,
    glosa
  };
}

/**
 * 1. ASIENTO DE APERTURA (Capital Social = Caja Inicial + Inventario Inicial al Costo)
 */
export function createOpeningEntry({ cashAmount = 5000, bankAmount = 10000, products = [], entryNumber = 1, date }) {
  const inventoryValue = roundCurrency(
    products.reduce((sum, p) => sum + (Number(p.cost) || 0) * (Number(p.stock) || 0), 0)
  );
  const totalCapital = roundCurrency(cashAmount + bankAmount + inventoryValue);

  const rows = [
    makeRow(CHART_OF_ACCOUNTS.CASH, cashAmount, 0),
    makeRow(CHART_OF_ACCOUNTS.BANK_CARDS, bankAmount, 0, 'Bancos Nacionales - Cuenta Corriente'),
    makeRow(CHART_OF_ACCOUNTS.INVENTORY, inventoryValue, 0),
    makeRow(CHART_OF_ACCOUNTS.SHARE_CAPITAL, 0, totalCapital)
  ];

  return finalizeEntry({
    entryNumber,
    timestamp: date ? `${date}T08:00:00` : new Date().toISOString(),
    voucherNumber: 'APERTURA-2026',
    docType: 'APERTURA',
    customerLabel: 'Comercial Perla de Oriente S.A. de C.V.',
    paymentMethod: 'cash',
    rows,
    glosa: `Asiento de apertura del ejercicio fiscal: aporte inicial en efectivo ($${cashAmount.toFixed(2)}), bancos ($${bankAmount.toFixed(2)}) e inventario inicial valuado al costo ($${inventoryValue.toFixed(2)}).`
  });
}

/**
 * 2. PARTIDA DE VENTA + COSTO DE VENTAS (Sistema Perpetuo)
 */
export function createJournalEntry(sale, entryNumber) {
  const { voucherNumber, docType, totals, customer, timestamp, paymentMethod = 'cash', creditTerms, items = [] } = sale;
  const rows = [];

  // A. Reconocimiento del cobro / cuenta por cobrar
  if (paymentMethod === 'credit') {
    rows.push(makeRow(CHART_OF_ACCOUNTS.RECEIVABLE, totals.totalPagar, 0));
  } else if (paymentMethod === 'card') {
    rows.push(makeRow(CHART_OF_ACCOUNTS.BANK_CARDS, totals.totalPagar, 0));
  } else {
    rows.push(makeRow(CHART_OF_ACCOUNTS.CASH, totals.totalPagar, 0));
  }

  // B. Anticipo IVA Retenido 1% (Gran Contribuyente)
  if (totals.retencion1 > 0) {
    rows.push(makeRow(CHART_OF_ACCOUNTS.RETENTION_ASSET, totals.retencion1, 0));
  }

  // C. Ingreso por ventas y Débito Fiscal IVA 13%
  rows.push(makeRow(CHART_OF_ACCOUNTS.SALES_REVENUE, 0, totals.baseGravada));
  rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_DEBIT, 0, totals.ivaDebito));

  // D. Costo de Ventas y Descarga de Inventario (NIIF para PYMES Sec. 13)
  const totalCost = roundCurrency(
    items.reduce((sum, item) => sum + (Number(item.cost) || 0) * (Number(item.quantity) || 0), 0)
  );
  if (totalCost > 0) {
    rows.push(makeRow(CHART_OF_ACCOUNTS.COST_OF_SALES, totalCost, 0));
    rows.push(makeRow(CHART_OF_ACCOUNTS.INVENTORY, 0, totalCost));
  }

  const docTypeName = docType === 'CCF' ? 'Comprobante de Crédito Fiscal' : 'Factura Consumidor Final';
  const customerLabel = docType === 'CCF' ? customer.businessName : (customer.name || 'Consumidor Final');
  let paymentText = 'al contado en efectivo';
  if (paymentMethod === 'card') paymentText = 'mediante tarjeta POS';
  if (paymentMethod === 'credit') paymentText = `a crédito comercial (${creditTerms || '15 días'})`;

  let glosa = `Venta de mercaderías ${paymentText} según ${docTypeName} N° ${voucherNumber} a "${customerLabel}".`;
  if (totals.retencion1 > 0) glosa += ` Incluye retención IVA 1%.`;
  if (totalCost > 0) glosa += ` Descarga de inventario al costo por $${totalCost.toFixed(2)}.`;

  return finalizeEntry({
    entryNumber,
    timestamp,
    voucherNumber,
    docType,
    customerLabel,
    paymentMethod,
    rows,
    glosa
  });
}

/**
 * 3. PARTIDA DE COMPRA DE MERCADERÍAS (Contado o Crédito)
 */
export function createPurchaseJournalEntry(purchase, entryNumber) {
  const isCredit = purchase.paymentMethod === 'credit';
  const creditAccount = isCredit ? CHART_OF_ACCOUNTS.SUPPLIERS : CHART_OF_ACCOUNTS.CASH;

  const rows = [
    makeRow(CHART_OF_ACCOUNTS.INVENTORY, purchase.baseGravada, 0),
    makeRow(CHART_OF_ACCOUNTS.IVA_CREDIT, purchase.ivaCredito, 0),
    makeRow(creditAccount, 0, purchase.total)
  ];

  return finalizeEntry({
    entryNumber,
    timestamp: purchase.date ? `${purchase.date}T10:00:00` : new Date().toISOString(),
    voucherNumber: purchase.docNumber || 'COMPRA',
    docType: purchase.docType || 'CCF',
    customerLabel: purchase.supplier,
    paymentMethod: purchase.paymentMethod || 'cash',
    rows,
    glosa: `Compra de mercaderías ${isCredit ? 'al crédito' : 'al contado'} según ${purchase.docType} N° ${purchase.docNumber} de "${purchase.supplier}".`
  });
}

/**
 * 4. PARTIDA DE GASTO OPERACIONAL (Con retención ISR 10% opcional por servicios)
 */
export function createExpenseJournalEntry(expense, entryNumber) {
  const expenseAcc = expense.category === 'Ventas' ? CHART_OF_ACCOUNTS.SALES_EXPENSES : CHART_OF_ACCOUNTS.ADMIN_EXPENSES;
  const isCredit = expense.paymentMethod === 'credit';
  const creditAcc = isCredit ? CHART_OF_ACCOUNTS.SUPPLIERS : CHART_OF_ACCOUNTS.CASH;
  const isr10 = roundCurrency(Number(expense.isrRetention) || 0);
  const netPayable = roundCurrency(expense.total - isr10);

  const rows = [
    makeRow(expenseAcc, expense.baseGravada, 0, expense.description),
    makeRow(CHART_OF_ACCOUNTS.IVA_CREDIT, expense.ivaCredito, 0),
    makeRow(creditAcc, 0, netPayable)
  ];

  if (isr10 > 0) {
    rows.push(makeRow(CHART_OF_ACCOUNTS.ISR_WITHHOLDING_PAYABLE, 0, isr10));
  }

  return finalizeEntry({
    entryNumber,
    timestamp: expense.date ? `${expense.date}T11:00:00` : new Date().toISOString(),
    voucherNumber: expense.docNumber || 'GASTO',
    docType: 'GASTO',
    customerLabel: expense.provider || expense.category,
    paymentMethod: expense.paymentMethod || 'cash',
    rows,
    glosa: `Registro de gasto de ${expense.category}: "${expense.description}"${isr10 > 0 ? ' (incluye retención ISR 10%)' : ''}.`
  });
}

/**
 * 5. PARTIDA DE COBRO A CLIENTE (Abono a Cuentas por Cobrar)
 */
export function createReceivablePaymentEntry({ voucherNumber, customerLabel, amount, paymentMethod = 'cash', entryNumber }) {
  const debitAcc = paymentMethod === 'card' ? CHART_OF_ACCOUNTS.BANK_CARDS : CHART_OF_ACCOUNTS.CASH;
  const rows = [
    makeRow(debitAcc, amount, 0),
    makeRow(CHART_OF_ACCOUNTS.RECEIVABLE, 0, amount)
  ];

  return finalizeEntry({
    entryNumber,
    timestamp: new Date().toISOString(),
    voucherNumber,
    docType: 'COBRO',
    customerLabel,
    paymentMethod,
    rows,
    glosa: `Abono recibido de "${customerLabel}" aplicado a factura al crédito N° ${voucherNumber}.`
  });
}

/**
 * 6. ASIENTO DE CIERRE CONTABLE Y LIQUIDACIÓN MENSUAL DE IVA
 */
export function createClosingEntry(journalEntries = [], entryNumber = 1) {
  const accounts = generateTAccounts(journalEntries);
  const rows = [];

  // A. Liquidación de IVA (Débito Fiscal vs Crédito Fiscal y Retenciones)
  const getSaldo = (code, subCode) => {
    const acc = accounts.find(a => a.code === code && a.subCode === subCode);
    return acc ? acc.saldoNatural : 0;
  };

  const ivaDebito = getSaldo('2107', '210701');
  const ivaCredito = getSaldo('1105', '110501');
  const ivaRetenido = getSaldo('1105', '110503');

  if (ivaDebito > 0 || ivaCredito > 0 || ivaRetenido > 0) {
    if (ivaDebito > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_DEBIT, ivaDebito, 0));
    if (ivaCredito > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_CREDIT, 0, ivaCredito));
    if (ivaRetenido > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.RETENTION_ASSET, 0, ivaRetenido));

    const netoIva = roundCurrency(ivaDebito - ivaCredito - ivaRetenido);
    if (netoIva > 0) {
      rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_NET_PAYABLE, 0, netoIva));
    } else if (netoIva < 0) {
      rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_REMANENT, Math.abs(netoIva), 0));
    }
  }

  // B. Cierre de Cuentas de Resultado (Ingresos, Costos y Gastos)
  let totalIngresos = 0;
  let totalCostosGastos = 0;

  accounts.forEach(acc => {
    if (acc.type === 'INGRESOS' && acc.saldoNatural !== 0) {
      rows.push({
        code: acc.code,
        accountName: acc.name,
        subCode: acc.subCode,
        subName: acc.subName,
        debit: acc.saldoNatural > 0 ? acc.saldoNatural : 0,
        credit: acc.saldoNatural < 0 ? Math.abs(acc.saldoNatural) : 0
      });
      totalIngresos = roundCurrency(totalIngresos + acc.saldoNatural);
    }
    if ((acc.type === 'COSTOS' || acc.type === 'GASTOS') && acc.saldoNatural !== 0) {
      rows.push({
        code: acc.code,
        accountName: acc.name,
        subCode: acc.subCode,
        subName: acc.subName,
        debit: acc.saldoNatural < 0 ? Math.abs(acc.saldoNatural) : 0,
        credit: acc.saldoNatural > 0 ? acc.saldoNatural : 0
      });
      totalCostosGastos = roundCurrency(totalCostosGastos + acc.saldoNatural);
    }
  });

  const utilidadNeta = roundCurrency(totalIngresos - totalCostosGastos);
  if (utilidadNeta > 0) {
    rows.push(makeRow(CHART_OF_ACCOUNTS.RETAINED_EARNINGS, 0, utilidadNeta));
  } else if (utilidadNeta < 0) {
    rows.push(makeRow(CHART_OF_ACCOUNTS.RETAINED_EARNINGS, Math.abs(utilidadNeta), 0, 'Pérdida Neta del Ejercicio'));
  }

  return finalizeEntry({
    entryNumber,
    timestamp: new Date().toISOString(),
    voucherNumber: 'CIERRE-PERIODO',
    docType: 'CIERRE',
    customerLabel: 'Cierre Contable y Fiscal',
    paymentMethod: 'cash',
    rows,
    glosa: `Partida de cierre del período: liquidación de IVA mensual (F-07) y traslado de resultados a Patrimonio (${utilidadNeta >= 0 ? 'Utilidad' : 'Pérdida'} neta: $${Math.abs(utilidadNeta).toFixed(2)}).`
  });
}

export function calculateLedgerTotals(journalEntries = []) {
  let accumulatedDebit = 0;
  let accumulatedCredit = 0;
  let balancedCount = 0;

  journalEntries.forEach(entry => {
    accumulatedDebit = roundCurrency(accumulatedDebit + entry.totalDebit);
    accumulatedCredit = roundCurrency(accumulatedCredit + entry.totalCredit);
    if (entry.isBalanced) balancedCount++;
  });

  return {
    entryCount: journalEntries.length,
    accumulatedDebit,
    accumulatedCredit,
    allBalanced: journalEntries.length === balancedCount,
    difference: roundCurrency(accumulatedDebit - accumulatedCredit)
  };
}

export function generateTAccounts(journalEntries = []) {
  const accountMap = {};

  journalEntries.forEach(entry => {
    entry.rows.forEach(row => {
      const key = `${row.code}|${row.subCode || ''}`;
      const classification = classifyAccount(row);

      if (!accountMap[key]) {
        accountMap[key] = {
          code: row.code,
          name: row.accountName,
          subCode: row.subCode || '',
          subName: row.subName || row.accountName,
          type: classification.type,
          normalBalance: classification.normalBalance,
          debits: [],
          credits: [],
          totalDebit: 0,
          totalCredit: 0,
          saldoDeudor: 0,
          saldoAcreedor: 0,
          saldoNatural: 0
        };
      }

      if (row.debit > 0) {
        accountMap[key].debits.push({
          entryNumber: entry.entryNumber,
          voucherNumber: entry.voucherNumber,
          amount: row.debit,
          date: entry.timestamp
        });
        accountMap[key].totalDebit = roundCurrency(accountMap[key].totalDebit + row.debit);
      }

      if (row.credit > 0) {
        accountMap[key].credits.push({
          entryNumber: entry.entryNumber,
          voucherNumber: entry.voucherNumber,
          amount: row.credit,
          date: entry.timestamp
        });
        accountMap[key].totalCredit = roundCurrency(accountMap[key].totalCredit + row.credit);
      }
    });
  });

  const tAccounts = Object.values(accountMap).map(acc => {
    const difference = roundCurrency(acc.totalDebit - acc.totalCredit);

    if (difference >= 0) {
      acc.saldoDeudor = difference;
      acc.saldoAcreedor = 0.00;
    } else {
      acc.saldoDeudor = 0.00;
      acc.saldoAcreedor = roundCurrency(-difference);
    }

    const debitNormal = ['ACTIVO', 'COSTOS', 'GASTOS'].includes(acc.type);
    acc.saldoNatural = debitNormal ? difference : roundCurrency(-difference);

    return acc;
  });

  tAccounts.sort((a, b) =>
    a.code.localeCompare(b.code) || a.subCode.localeCompare(b.subCode)
  );

  return tAccounts;
}

/**
 * Libro Mayor en esquemas T con el plan de 23 cuentas de la empresa.
 * Siempre devuelve todas las cuentas del plan, tengan o no movimiento.
 * Algunas cuentas son resúmenes (por ejemplo Efectivo = Caja + Bancos),
 * por eso consolidan los movimientos de sus subcuentas sin duplicarlos.
 */
export function generateLibroMayor(journalEntries = []) {
  const tAccounts = generateTAccounts(journalEntries);
  const byKey = new Map(tAccounts.map(acc => [`${acc.code}|${acc.subCode}`, acc]));

  return LIBRO_MAYOR_CHART.map(def => {
    const keys = def.incluye
      ? def.incluye.map(subCode => `${def.code}|${subCode}`)
      : [`${def.code}|${def.subCode}`];
    const sources = keys.map(key => byKey.get(key)).filter(Boolean);

    const movements = field => sources
      .flatMap(acc => acc[field].map(mov => ({ ...mov, code: acc.code, subCode: acc.subCode })))
      .sort((a, b) =>
        String(a.date || '').localeCompare(String(b.date || '')) ||
        Number(a.entryNumber || 0) - Number(b.entryNumber || 0) ||
        String(a.voucherNumber || '').localeCompare(String(b.voucherNumber || ''))
      );

    const debits = movements('debits');
    const credits = movements('credits');
    const totalDebit = roundCurrency(sources.reduce((sum, acc) => sum + acc.totalDebit, 0));
    const totalCredit = roundCurrency(sources.reduce((sum, acc) => sum + acc.totalCredit, 0));
    const difference = roundCurrency(totalDebit - totalCredit);
    const debitNormal = ['ACTIVO', 'COSTOS', 'GASTOS'].includes(def.type);

    return {
      numero: def.numero,
      code: def.code,
      subCode: def.subCode,
      name: def.name,
      subName: def.subName,
      type: def.type,
      normalBalance: def.normalBalance,
      esResumen: Boolean(def.incluye),
      excluirTotales: Boolean(def.excluirTotales),
      incluye: def.incluye || [],
      debits,
      credits,
      totalDebit,
      totalCredit,
      saldoDeudor: difference >= 0 ? difference : 0,
      saldoAcreedor: difference < 0 ? roundCurrency(-difference) : 0,
      saldoNatural: debitNormal ? difference : roundCurrency(-difference),
      hasMovements: debits.length + credits.length > 0
    };
  });
}

export function generateTrialBalance(journalEntries = []) {
  const accounts = generateTAccounts(journalEntries);
  const totalDebit = roundCurrency(accounts.reduce((sum, acc) => sum + acc.totalDebit, 0));
  const totalCredit = roundCurrency(accounts.reduce((sum, acc) => sum + acc.totalCredit, 0));

  return {
    accounts,
    totalDebit,
    totalCredit,
    difference: roundCurrency(totalDebit - totalCredit),
    balanced: Math.abs(totalDebit - totalCredit) < 0.009
  };
}

export function generateIncomeStatement(journalEntries = []) {
  const accounts = generateTAccounts(journalEntries);
  const revenueAccounts = accounts.filter(acc => acc.type === 'INGRESOS');
  const costAccounts = accounts.filter(acc => acc.type === 'COSTOS');
  const expenseAccounts = accounts.filter(acc => acc.type === 'GASTOS');

  const sumBalances = list => roundCurrency(list.reduce((sum, acc) => sum + acc.saldoNatural, 0));

  const totalRevenue = sumBalances(revenueAccounts);
  const totalCost = sumBalances(costAccounts);
  const totalExpense = sumBalances(expenseAccounts);
  const utilidadBruta = roundCurrency(totalRevenue - totalCost);

  return {
    revenueAccounts,
    costAccounts,
    expenseAccounts,
    totalRevenue,
    totalCost,
    utilidadBruta,
    totalExpense,
    utilidadNeta: roundCurrency(utilidadBruta - totalExpense)
  };
}

export function generateBalanceSheet(journalEntries = []) {
  const accounts = generateTAccounts(journalEntries);
  const assets = accounts.filter(acc => acc.type === 'ACTIVO');
  const liabilities = accounts.filter(acc => acc.type === 'PASIVO');
  const equityAccounts = accounts.filter(acc => acc.type === 'PATRIMONIO');
  const income = generateIncomeStatement(journalEntries);

  const sumBalances = list => roundCurrency(list.reduce((sum, acc) => sum + acc.saldoNatural, 0));

  const totalAssets = sumBalances(assets);
  const totalLiabilities = sumBalances(liabilities);
  const totalEquityDirect = sumBalances(equityAccounts);
  // Si aún no se ha corrido el asiento de cierre, incorpora la utilidad del ejercicio
  const hasClosingResult = equityAccounts.some(a => a.subCode === '310201' && a.saldoNatural !== 0);
  const utilidadPendiente = hasClosingResult ? 0 : income.utilidadNeta;

  const totalEquity = roundCurrency(totalEquityDirect + utilidadPendiente);
  const totalLiabilitiesAndEquity = roundCurrency(totalLiabilities + totalEquity);

  return {
    assets,
    liabilities,
    equityAccounts,
    utilidadNeta: utilidadPendiente,
    totalAssets,
    totalLiabilities,
    totalEquityDirect,
    totalEquity,
    totalLiabilitiesAndEquity,
    balanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.009
  };
}

/**
 * Resumen Unificado de Liquidación Tributaria de IVA (Formulario F-07 El Salvador)
 * Incluye Ventas (FCF + CCF), Crédito Fiscal (Compras + Gastos), Retenciones 1% y Remanente.
 */
export function generateF07Summary(sales = [], purchases = [], expenses = []) {
  let ventasConsumidorFinal = 0;
  let debitoConsumidorFinal = 0;
  let ventasContribuyentes = 0;
  let debitoContribuyentes = 0;
  let totalRetenciones1 = 0;

  sales.forEach(sale => {
    if (sale.docType === 'CCF') {
      ventasContribuyentes = roundCurrency(ventasContribuyentes + sale.totals.baseGravada);
      debitoContribuyentes = roundCurrency(debitoContribuyentes + sale.totals.ivaDebito);
    } else {
      ventasConsumidorFinal = roundCurrency(ventasConsumidorFinal + sale.totals.baseGravada);
      debitoConsumidorFinal = roundCurrency(debitoConsumidorFinal + sale.totals.ivaDebito);
    }

    if (sale.totals.retencion1 > 0) {
      totalRetenciones1 = roundCurrency(totalRetenciones1 + sale.totals.retencion1);
    }
  });

  const creditoCompras = roundCurrency(purchases.reduce((acc, p) => acc + (Number(p.ivaCredito) || 0), 0));
  const creditoGastos = roundCurrency(expenses.reduce((acc, e) => acc + (Number(e.ivaCredito) || 0), 0));
  const totalCreditoFiscal = roundCurrency(creditoCompras + creditoGastos);

  const totalVentasGravadas = roundCurrency(ventasConsumidorFinal + ventasContribuyentes);
  const totalDebitoFiscal = roundCurrency(debitoConsumidorFinal + debitoContribuyentes);
  const balanceIva = roundCurrency(totalDebitoFiscal - totalCreditoFiscal - totalRetenciones1);

  return {
    ventasConsumidorFinal,
    debitoConsumidorFinal,
    ventasContribuyentes,
    debitoContribuyentes,
    totalVentasGravadas,
    totalDebitoFiscal,
    creditoCompras,
    creditoGastos,
    totalCreditoFiscal,
    totalRetenciones1,
    impuestoNetoAPagar: balanceIva > 0 ? balanceIva : 0,
    remanenteCreditoFiscal: balanceIva < 0 ? Math.abs(balanceIva) : 0
  };
}