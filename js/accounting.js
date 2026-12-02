/**
 * Motor Contable — Perla de Oriente (empresa individual)
 * Partida Doble, Inventario Perpetuo, Mayorización (Cuentas T),
 * Asientos de Apertura/Cierre y Liquidación F-07 (NIIF para PYMES - El Salvador).
 */

import { roundCurrency, TAX_CONFIG } from './billing.js';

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
  },
  PAYMENT_ON_ACCOUNT: {
    code: '1105',
    name: 'Pagos a Cuenta y Retenciones de Impuesto',
    subCode: '110504',
    subName: 'Pago a cuenta del ISR (1.75%)',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  FURNITURE: {
    code: '1301',
    name: 'Propiedad, Planta y Equipo',
    subCode: '130101',
    subName: 'Mobiliario y equipo de oficina',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  ACCUM_DEPR_FURNITURE: {
    code: '1301',
    name: 'Propiedad, Planta y Equipo',
    subCode: '130102',
    subName: 'Depreciación acumulada de mobiliario',
    type: 'ACTIVO',
    normalBalance: 'ACREEDOR'
  },
  VEHICLES: {
    code: '1302',
    name: 'Propiedad, Planta y Equipo',
    subCode: '130201',
    subName: 'Equipo de transporte',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  ACCUM_DEPR_VEHICLES: {
    code: '1302',
    name: 'Propiedad, Planta y Equipo',
    subCode: '130202',
    subName: 'Depreciación acumulada de equipo de transporte',
    type: 'ACTIVO',
    normalBalance: 'ACREEDOR'
  },
  ISSS_PAYABLE: {
    code: '2108',
    name: 'Retenciones y cuotas por pagar',
    subCode: '210801',
    subName: 'ISSS por pagar',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  AFP_PAYABLE: {
    code: '2108',
    name: 'Retenciones y cuotas por pagar',
    subCode: '210802',
    subName: 'AFP por pagar',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  WAGES_PAYABLE: {
    code: '2109',
    name: 'Sueldos por pagar',
    subCode: '210901',
    subName: 'Sueldos y salarios por pagar',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  ISR_PAYABLE: {
    code: '2107',
    name: 'Impuestos por Pagar',
    subCode: '210704',
    subName: 'Impuesto sobre la renta por pagar',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  PL_SUMMARY: {
    code: '3103',
    name: 'Pérdidas y Ganancias',
    subCode: '310301',
    subName: 'Pérdidas y Ganancias',
    type: 'PATRIMONIO',
    normalBalance: 'ACREEDOR'
  },
  SALES_RETURNS: {
    code: '5101',
    name: 'Ingresos por Actividades Ordinarias',
    subCode: '510102',
    subName: 'Devoluciones sobre ventas',
    type: 'INGRESOS',
    normalBalance: 'DEUDOR'
  },
  WAGES_EXPENSE: {
    code: '7101',
    name: 'Gastos de Administración',
    subCode: '710103',
    subName: 'Sueldos y salarios',
    type: 'GASTOS',
    normalBalance: 'DEUDOR'
  },
  EMPLOYER_EXPENSE: {
    code: '7101',
    name: 'Gastos de Administración',
    subCode: '710104',
    subName: 'Cuotas patronales ISSS y AFP',
    type: 'GASTOS',
    normalBalance: 'DEUDOR'
  },
  DEPRECIATION_EXPENSE: {
    code: '7101',
    name: 'Gastos de Administración',
    subCode: '710105',
    subName: 'Gasto por depreciación',
    type: 'GASTOS',
    normalBalance: 'DEUDOR'
  },
  ISR_EXPENSE: {
    code: '8101',
    name: 'Impuesto sobre la renta',
    subCode: '810101',
    subName: 'ISR pago a cuenta 1.75%',
    type: 'GASTOS',
    normalBalance: 'DEUDOR'
  }
};

export const ADJUSTMENT_SOURCES = new Set(['ajuste-iva', 'ajuste-depreciacion', 'ajuste-pago-cuenta']);
export const CLOSING_SOURCES = new Set(['cierre', 'cierre-resultados', 'cierre-utilidad']);

const ACCOUNT_CLASSIFICATION = Object.values(CHART_OF_ACCOUNTS).reduce((map, acc) => {
  map[`${acc.code}|${acc.subCode}`] = { type: acc.type, normalBalance: acc.normalBalance };
  return map;
}, {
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

export function assertBalancedEntry(entry) {
  const debitCents = Math.round(roundCurrency(entry?.totalDebit) * 100);
  const creditCents = Math.round(roundCurrency(entry?.totalCredit) * 100);
  if (Math.abs(debitCents - creditCents) >= 1) {
    throw new Error('La partida no cuadra: el debe y el haber deben ser iguales (diferencia menor a $0.01).');
  }
  return entry;
}

function finalizeEntry({ entryNumber, timestamp, voucherNumber, docType, customerLabel, paymentMethod, glosa, rows, source }) {
  const cleanRows = rows.filter(r => r.debit > 0 || r.credit > 0);
  const totalDebit = roundCurrency(cleanRows.reduce((acc, r) => acc + r.debit, 0));
  const totalCredit = roundCurrency(cleanRows.reduce((acc, r) => acc + r.credit, 0));
  const entry = {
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
    isBalanced: true,
    source: source || '',
    glosa
  };
  return assertBalancedEntry(entry);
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
    customerLabel: 'Perla de Oriente',
    paymentMethod: 'cash',
    source: 'apertura',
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
    source: 'venta',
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
    source: purchase.source || 'compra',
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
    source: 'gasto',
    rows,
    glosa: `Registro de gasto de ${expense.category}: "${expense.description}"${isr10 > 0 ? ' (incluye retención ISR 10%)' : ''}.`
  });
}

/**
 * Partida de reversión: invierte debe y haber sin borrar la partida original.
 */
export function createReversalEntry(original, entryNumber, reason) {
  if (!original?.rows?.length) {
    throw new Error('No hay una partida registrada para revertir.');
  }

  const rows = original.rows.map(row => ({
    ...row,
    debit: row.credit,
    credit: row.debit
  }));

  const entry = finalizeEntry({
    entryNumber,
    timestamp: new Date().toISOString(),
    voucherNumber: original.voucherNumber,
    docType: 'REVERSION',
    customerLabel: original.customerLabel,
    paymentMethod: original.paymentMethod,
    source: 'reversion',
    rows,
    glosa: `Reversión de la partida ${original.entryNumber}${original.voucherNumber ? ` (${original.voucherNumber})` : ''}. ${reason}`
  });
  entry.reversesEntryId = original.id;
  return entry;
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
    source: 'cobro',
    rows,
    glosa: `Abono recibido de "${customerLabel}" aplicado a factura al crédito N° ${voucherNumber}.`
  });
}

/**
 * 6. ASIENTO DE CIERRE CONTABLE Y LIQUIDACIÓN MENSUAL DE IVA
 */
export function createClosingEntry(journalEntries = [], entryNumber = 1, period = {}) {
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

  const entry = finalizeEntry({
    entryNumber,
    timestamp: period.end ? `${period.end}T23:59:59` : new Date().toISOString(),
    voucherNumber: 'CIERRE-PERIODO',
    docType: 'CIERRE',
    customerLabel: 'Cierre Contable y Fiscal',
    paymentMethod: 'cash',
    source: 'cierre',
    rows,
    glosa: `Partida de cierre del período: liquidación de IVA mensual (F-07) y traslado de resultados a Patrimonio (${utilidadNeta >= 0 ? 'Utilidad' : 'Pérdida'} neta: $${Math.abs(utilidadNeta).toFixed(2)}).`
  });
  entry.periodStart = period.start || '';
  entry.periodEnd = period.end || '';
  return entry;
}

/** Mes calendario de una fecha ISO (YYYY-MM-DD). */
export function monthPeriod(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    start: `${match[1]}-${match[2]}-01`,
    end: `${match[1]}-${match[2]}-${String(lastDay).padStart(2, '0')}`
  };
}

export function isDateInsidePeriods(dateValue, periods = []) {
  const day = String(dateValue || '').slice(0, 10);
  return periods.some(period => period?.start && period?.end && day >= period.start && day <= period.end);
}

/**
 * Conserva compras, gastos, apertura, cierre y sus reversiones que SQL no devolvió.
 * Las partidas de venta que sí vienen de la API se reemplazan por las del servidor.
 */
export function mergeJournalEntries(localEntries = [], remoteEntries = [], books = {}) {
  const linkedIds = new Set();
  [...(books.purchases || []), ...(books.expenses || [])].forEach(doc => {
    if (doc.journalEntryId) linkedIds.add(doc.journalEntryId);
    if (doc.reversalEntryId) linkedIds.add(doc.reversalEntryId);
  });

  const protectedDocTypes = new Set(['APERTURA', 'CIERRE', 'GASTO', 'REVERSION', 'COMPRA', 'AJUSTE', 'PLANILLA', 'ACTIVO', 'NC-VENTA', 'NC-COMPRA']);
  const protectedSources = new Set(['compra', 'gasto', 'apertura', 'cierre', 'cierre-resultados', 'cierre-utilidad', 'reversion', 'reabastecimiento', 'planilla', 'activo', 'ajuste-iva', 'ajuste-depreciacion', 'ajuste-pago-cuenta', 'nota-credito']);
  const remoteIds = new Set(remoteEntries.map(entry => entry.id));

  const kept = localEntries.filter(entry => {
    if (!entry || remoteIds.has(entry.id)) return false;
    return linkedIds.has(entry.id)
      || protectedDocTypes.has(entry.docType)
      || protectedSources.has(entry.source);
  });

  return [...remoteEntries, ...kept].sort(
    (a, b) => (Number(b.entryNumber) || 0) - (Number(a.entryNumber) || 0)
  );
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
  const hasClosingResult = journalEntries.some(entry => entry.docType === 'CIERRE' || CLOSING_SOURCES.has(entry.source));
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

  const creditoCompras = roundCurrency(purchases.filter(p => !p.voided).reduce((acc, p) => acc + (Number(p.ivaCredito) || 0), 0));
  const creditoGastos = roundCurrency(expenses.filter(e => !e.voided).reduce((acc, e) => acc + (Number(e.ivaCredito) || 0), 0));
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

export function entriesForTrialBalance(journalEntries = [], { adjusted = false } = {}) {
  return journalEntries.filter(entry => {
    if (entry.docType === 'CIERRE' || CLOSING_SOURCES.has(entry.source)) return false;
    if (!adjusted && ADJUSTMENT_SOURCES.has(entry.source)) return false;
    return true;
  });
}

export function entriesForStatements(journalEntries = []) {
  return journalEntries.filter(entry => entry.docType !== 'CIERRE' && !CLOSING_SOURCES.has(entry.source));
}

function saldoOf(accounts, subCode) {
  return accounts.find(account => account.subCode === subCode)?.saldoNatural || 0;
}

function sumByCode(accounts, code) {
  return roundCurrency(accounts.filter(account => account.code === code).reduce((sum, account) => sum + account.saldoNatural, 0));
}

export function payrollLine(salary) {
  const gross = roundCurrency(salary);
  const isssLabor = roundCurrency(gross * TAX_CONFIG.ISSS_LABOR);
  const afpLabor = roundCurrency(gross * TAX_CONFIG.AFP_LABOR);
  const isssPatron = roundCurrency(gross * TAX_CONFIG.ISSS_PATRONAL);
  const afpPatron = roundCurrency(gross * TAX_CONFIG.AFP_PATRONAL);
  const net = roundCurrency(gross - isssLabor - afpLabor);
  return {
    gross,
    isssLabor,
    afpLabor,
    isssPatron,
    afpPatron,
    net,
    isssPayable: roundCurrency(isssLabor + isssPatron),
    afpPayable: roundCurrency(afpLabor + afpPatron)
  };
}

export function createPayrollEntry(employees = [], entryNumber, date) {
  const lines = employees.map(employee => ({ ...employee, ...payrollLine(employee.salary) }));
  const sum = key => roundCurrency(lines.reduce((total, line) => total + line[key], 0));
  const gross = sum('gross');
  const employer = roundCurrency(sum('isssPatron') + sum('afpPatron'));
  const rows = [
    makeRow(CHART_OF_ACCOUNTS.WAGES_EXPENSE, gross, 0),
    makeRow(CHART_OF_ACCOUNTS.EMPLOYER_EXPENSE, employer, 0),
    makeRow(CHART_OF_ACCOUNTS.ISSS_PAYABLE, 0, sum('isssPayable')),
    makeRow(CHART_OF_ACCOUNTS.AFP_PAYABLE, 0, sum('afpPayable')),
    makeRow(CHART_OF_ACCOUNTS.WAGES_PAYABLE, 0, sum('net'))
  ];
  return finalizeEntry({
    entryNumber,
    timestamp: date ? `${date}T09:00:00` : new Date().toISOString(),
    voucherNumber: 'PLANILLA',
    docType: 'PLANILLA',
    customerLabel: 'Planilla de sueldos',
    source: 'planilla',
    rows,
    glosa: `Planilla de sueldos: ISSS laboral 3% y AFP 7.25%; cuotas patronales ISSS 7.5% y AFP 8.75%. ${lines.length} empleado(s).`
  });
}

export function monthlyDepreciation(asset) {
  const cost = roundCurrency(asset.cost);
  const years = Number(asset.usefulLifeYears) || 0;
  const months = years * 12;
  if (cost <= 0 || months <= 0) return 0;
  const already = roundCurrency(asset.accumulated || 0);
  const remaining = roundCurrency(cost - already);
  if (remaining <= 0) return 0;
  return roundCurrency(Math.min(remaining, cost / months));
}

export function createAssetEntry(asset, entryNumber) {
  const account = asset.kind === 'transporte' ? CHART_OF_ACCOUNTS.VEHICLES : CHART_OF_ACCOUNTS.FURNITURE;
  const credit = asset.paymentMethod === 'credit' ? CHART_OF_ACCOUNTS.SUPPLIERS : CHART_OF_ACCOUNTS.CASH;
  return finalizeEntry({
    entryNumber,
    timestamp: asset.date ? `${asset.date}T09:30:00` : new Date().toISOString(),
    voucherNumber: asset.docNumber || 'ACTIVO',
    docType: 'ACTIVO',
    customerLabel: asset.name,
    paymentMethod: asset.paymentMethod || 'cash',
    source: 'activo',
    rows: [
      makeRow(account, asset.cost, 0, asset.name),
      makeRow(credit, 0, asset.cost)
    ],
    glosa: `Alta de ${asset.kind === 'transporte' ? 'equipo de transporte' : 'mobiliario'}: "${asset.name}", costo $${Number(asset.cost).toFixed(2)}, vida útil ${asset.usefulLifeYears} años.`
  });
}

export function createDepreciationEntry(assets = [], entryNumber, date) {
  let furniture = 0;
  let vehicles = 0;
  assets.forEach(asset => {
    const amount = monthlyDepreciation(asset);
    if (asset.kind === 'transporte') vehicles = roundCurrency(vehicles + amount);
    else furniture = roundCurrency(furniture + amount);
  });
  const total = roundCurrency(furniture + vehicles);
  const rows = [makeRow(CHART_OF_ACCOUNTS.DEPRECIATION_EXPENSE, total, 0)];
  if (furniture > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.ACCUM_DEPR_FURNITURE, 0, furniture));
  if (vehicles > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.ACCUM_DEPR_VEHICLES, 0, vehicles));
  return finalizeEntry({
    entryNumber,
    timestamp: date ? `${date}T18:00:00` : new Date().toISOString(),
    voucherNumber: 'AJUSTE-DEPRECIACION',
    docType: 'AJUSTE',
    customerLabel: 'Depreciación del período',
    source: 'ajuste-depreciacion',
    rows,
    glosa: 'Ajuste por depreciación en línea recta del período: gasto por depreciación contra depreciación acumulada.'
  });
}

export function grossSalesCredits(journalEntries = []) {
  const accounts = generateTAccounts(entriesForStatements(journalEntries));
  const sales = accounts.find(account => account.subCode === '510101');
  return sales ? sales.totalCredit : 0;
}

export function createPaymentOnAccountEntry(grossIncome, entryNumber, date) {
  const amount = roundCurrency(grossIncome * TAX_CONFIG.PAGO_A_CUENTA_RATE);
  return finalizeEntry({
    entryNumber,
    timestamp: date ? `${date}T18:10:00` : new Date().toISOString(),
    voucherNumber: 'AJUSTE-PAGO-CUENTA',
    docType: 'AJUSTE',
    customerLabel: 'Pago a cuenta 1.75%',
    source: 'ajuste-pago-cuenta',
    rows: [
      makeRow(CHART_OF_ACCOUNTS.ISR_EXPENSE, amount, 0),
      makeRow(CHART_OF_ACCOUNTS.CASH, 0, amount)
    ],
    glosa: `Ajuste de pago a cuenta del 1.75% sobre ingresos brutos de $${Number(grossIncome).toFixed(2)}, pagado con caja.`
  });
}

export function createIvaSettlementEntry(journalEntries = [], entryNumber, period = {}) {
  const accounts = generateTAccounts(journalEntries);
  const getSaldo = (code, subCode) => accounts.find(account => account.code === code && account.subCode === subCode)?.saldoNatural || 0;
  const ivaDebito = getSaldo('2107', '210701');
  const ivaCredito = getSaldo('1105', '110501');
  const ivaRetenido = getSaldo('1105', '110503');
  const rows = [];
  if (ivaDebito > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_DEBIT, ivaDebito, 0));
  if (ivaCredito > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_CREDIT, 0, ivaCredito));
  if (ivaRetenido > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.RETENTION_ASSET, 0, ivaRetenido));
  const netoIva = roundCurrency(ivaDebito - ivaCredito - ivaRetenido);
  if (netoIva > 0) rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_NET_PAYABLE, 0, netoIva));
  else if (netoIva < 0) rows.push(makeRow(CHART_OF_ACCOUNTS.IVA_REMANENT, Math.abs(netoIva), 0));
  if (!rows.length) return null;
  const entry = finalizeEntry({
    entryNumber,
    timestamp: period.end ? `${period.end}T20:00:00` : new Date().toISOString(),
    voucherNumber: 'AJUSTE-IVA',
    docType: 'AJUSTE',
    customerLabel: 'Liquidación de IVA',
    source: 'ajuste-iva',
    rows,
    glosa: `Ajuste de liquidación de IVA: débito fiscal $${ivaDebito.toFixed(2)} contra crédito fiscal $${ivaCredito.toFixed(2)}. ${netoIva >= 0 ? 'IVA por pagar' : 'Remanente'}: $${Math.abs(netoIva).toFixed(2)}.`
  });
  entry.periodStart = period.start || '';
  entry.periodEnd = period.end || '';
  return entry;
}

function closeNominalRows(accounts) {
  const rows = [];
  let ingresos = 0;
  let costosGastos = 0;
  accounts.forEach(account => {
    if (account.saldoNatural === 0) return;
    if (account.type === 'INGRESOS') {
      rows.push({
        code: account.code,
        accountName: account.name,
        subCode: account.subCode,
        subName: account.subName,
        debit: account.saldoNatural > 0 ? account.saldoNatural : 0,
        credit: account.saldoNatural < 0 ? Math.abs(account.saldoNatural) : 0
      });
      ingresos = roundCurrency(ingresos + account.saldoNatural);
    }
    if (account.type === 'COSTOS' || account.type === 'GASTOS') {
      rows.push({
        code: account.code,
        accountName: account.name,
        subCode: account.subCode,
        subName: account.subName,
        debit: account.saldoNatural < 0 ? Math.abs(account.saldoNatural) : 0,
        credit: account.saldoNatural > 0 ? account.saldoNatural : 0
      });
      costosGastos = roundCurrency(costosGastos + account.saldoNatural);
    }
  });
  return { rows, utilidad: roundCurrency(ingresos - costosGastos) };
}

export function createClosingSteps(journalEntries = [], entryNumber = 1, period = {}) {
  const posted = [];
  const working = [...journalEntries];
  let number = entryNumber;

  if (!working.some(entry => entry.source === 'ajuste-iva')) {
    const iva = createIvaSettlementEntry(working, number, period);
    if (iva) {
      posted.push(iva);
      working.push(iva);
      number += 1;
    }
  }

  const nominal = closeNominalRows(generateTAccounts(working));
  if (nominal.utilidad > 0) nominal.rows.push(makeRow(CHART_OF_ACCOUNTS.PL_SUMMARY, 0, nominal.utilidad));
  else if (nominal.utilidad < 0) nominal.rows.push(makeRow(CHART_OF_ACCOUNTS.PL_SUMMARY, Math.abs(nominal.utilidad), 0, 'Pérdida del período'));
  if (!nominal.rows.length) return posted;

  const results = finalizeEntry({
    entryNumber: number,
    timestamp: period.end ? `${period.end}T22:00:00` : new Date().toISOString(),
    voucherNumber: 'CIERRE-RESULTADOS',
    docType: 'CIERRE',
    customerLabel: 'Cierre de resultados',
    source: 'cierre-resultados',
    rows: nominal.rows,
    glosa: 'Cierre 1: se saldan ingresos, costos y gastos contra Pérdidas y Ganancias.'
  });
  results.periodStart = period.start || '';
  results.periodEnd = period.end || '';
  posted.push(results);
  working.push(results);
  number += 1;

  const profit = saldoOf(generateTAccounts(working), '310301');
  if (profit === 0) return posted;
  const utilityRows = profit >= 0
    ? [makeRow(CHART_OF_ACCOUNTS.PL_SUMMARY, profit, 0), makeRow(CHART_OF_ACCOUNTS.RETAINED_EARNINGS, 0, profit, 'Utilidad del ejercicio')]
    : [makeRow(CHART_OF_ACCOUNTS.RETAINED_EARNINGS, Math.abs(profit), 0, 'Pérdida del ejercicio'), makeRow(CHART_OF_ACCOUNTS.PL_SUMMARY, 0, Math.abs(profit))];
  const utility = finalizeEntry({
    entryNumber: number,
    timestamp: period.end ? `${period.end}T23:00:00` : new Date().toISOString(),
    voucherNumber: 'CIERRE-UTILIDAD',
    docType: 'CIERRE',
    customerLabel: 'Utilidad del ejercicio',
    source: 'cierre-utilidad',
    rows: utilityRows,
    glosa: 'Cierre 2: se traslada el saldo de Pérdidas y Ganancias a Utilidad del ejercicio.'
  });
  utility.periodStart = period.start || '';
  utility.periodEnd = period.end || '';
  posted.push(utility);
  return posted;
}

export function createSalesCreditNoteEntry(note, entryNumber) {
  const creditAccount = note.paymentMethod === 'credit' ? CHART_OF_ACCOUNTS.RECEIVABLE : (note.paymentMethod === 'card' ? CHART_OF_ACCOUNTS.BANK_CARDS : CHART_OF_ACCOUNTS.CASH);
  const rows = [
    makeRow(CHART_OF_ACCOUNTS.SALES_RETURNS, note.base, 0),
    makeRow(CHART_OF_ACCOUNTS.IVA_DEBIT, note.iva, 0),
    makeRow(creditAccount, 0, note.total)
  ];
  if (note.cost > 0) {
    rows.push(makeRow(CHART_OF_ACCOUNTS.INVENTORY, note.cost, 0));
    rows.push(makeRow(CHART_OF_ACCOUNTS.COST_OF_SALES, 0, note.cost));
  }
  return finalizeEntry({
    entryNumber,
    timestamp: note.date ? `${note.date}T15:00:00` : new Date().toISOString(),
    voucherNumber: note.docNumber,
    docType: 'NC-VENTA',
    customerLabel: note.customer,
    paymentMethod: note.paymentMethod || 'cash',
    source: 'nota-credito',
    rows,
    glosa: `Nota de crédito sobre venta ${note.relatedDocument || ''}: disminuye ingreso, débito fiscal, costo de ventas y repone inventario.`
  });
}

export function createPurchaseCreditNoteEntry(note, entryNumber) {
  const debitAccount = note.paymentMethod === 'credit' ? CHART_OF_ACCOUNTS.SUPPLIERS : CHART_OF_ACCOUNTS.CASH;
  return finalizeEntry({
    entryNumber,
    timestamp: note.date ? `${note.date}T15:30:00` : new Date().toISOString(),
    voucherNumber: note.docNumber,
    docType: 'NC-COMPRA',
    customerLabel: note.supplier,
    paymentMethod: note.paymentMethod || 'cash',
    source: 'nota-credito',
    rows: [
      makeRow(debitAccount, note.total, 0),
      makeRow(CHART_OF_ACCOUNTS.INVENTORY, 0, note.base),
      makeRow(CHART_OF_ACCOUNTS.IVA_CREDIT, 0, note.iva)
    ],
    glosa: `Nota de crédito sobre compra ${note.relatedDocument || ''}: disminuye inventario y crédito fiscal.`
  });
}

export function generateClassIncomeStatement(journalEntries = []) {
  const accounts = generateTAccounts(entriesForStatements(journalEntries));
  const ventas = roundCurrency(Math.max(saldoOf(accounts, '510101'), 0));
  const returnsNatural = saldoOf(accounts, '510102');
  const devoluciones = roundCurrency(returnsNatural < 0 ? -returnsNatural : 0);
  const ventasNetas = roundCurrency(ventas - devoluciones);
  const costo = roundCurrency(Math.max(saldoOf(accounts, '610101'), 0));
  const utilidadBruta = roundCurrency(ventasNetas - costo);
  const gastosVenta = sumByCode(accounts, '7102');
  const gastosAdmin = roundCurrency(sumByCode(accounts, '7101'));
  const utilidadOperacion = roundCurrency(utilidadBruta - gastosVenta - gastosAdmin);
  const isr = roundCurrency(Math.max(sumByCode(accounts, '8101'), 0));
  return {
    ventas,
    devoluciones,
    ventasNetas,
    costo,
    utilidadBruta,
    gastosVenta,
    gastosAdmin,
    utilidadOperacion,
    isr,
    utilidadNeta: roundCurrency(utilidadOperacion - isr)
  };
}