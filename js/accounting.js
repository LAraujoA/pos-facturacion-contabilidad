/**
 * Motor Contable — Comercial Perla de Oriente S.A. de C.V.
 * Generación de Partidas de Diario en Partida Doble, Cuentas T (Mayorización)
 * y Liquidación Fiscal F-07 conforme a NIIF para PYMES y Código Tributario.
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
  RETENTION_ASSET: {
    code: '1105',
    name: 'Pagos a Cuenta y Retenciones de Impuesto',
    subCode: '110503',
    subName: 'Anticipo IVA Retenido 1% (Gran Contribuyente)',
    type: 'ACTIVO',
    normalBalance: 'DEUDOR'
  },
  IVA_DEBIT: {
    code: '2107',
    name: 'Impuestos por Pagar',
    subCode: '210701',
    subName: 'Débito Fiscal IVA (13%)',
    type: 'PASIVO',
    normalBalance: 'ACREEDOR'
  },
  SALES_REVENUE: {
    code: '5101',
    name: 'Ingresos por Actividades Ordinarias',
    subCode: '510101',
    subName: 'Ventas de Mercaderías (Muebles y Electrodomésticos)',
    type: 'INGRESOS',
    normalBalance: 'ACREEDOR'
  }
};

const ACCOUNT_CLASSIFICATION = {
  '1101|110101': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1101|110102': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1102|110201': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1105|110501': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1105|110502': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1105|110503': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1201|120101': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '2011|201101': { type: 'PASIVO', normalBalance: 'ACREEDOR' },
  '2107|210701': { type: 'PASIVO', normalBalance: 'ACREEDOR' },
  '3101|310101': { type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  '5101|510101': { type: 'INGRESOS', normalBalance: 'ACREEDOR' },
  '5101|510102': { type: 'INGRESOS', normalBalance: 'DEUDOR' },
  '6101|610101': { type: 'COSTOS', normalBalance: 'DEUDOR' },
  '7101|710101': { type: 'GASTOS', normalBalance: 'DEUDOR' },
  '7102|710101': { type: 'GASTOS', normalBalance: 'DEUDOR' }
};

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
 * Genera la partida de diario contable a partir de una venta realizada.
 */
export function createJournalEntry(sale, entryNumber) {
  const { voucherNumber, docType, totals, customer, timestamp, paymentMethod = 'cash', creditTerms } = sale;
  const rows = [];

  if (paymentMethod === 'credit') {
    rows.push({
      code: CHART_OF_ACCOUNTS.RECEIVABLE.code,
      accountName: CHART_OF_ACCOUNTS.RECEIVABLE.name,
      subCode: CHART_OF_ACCOUNTS.RECEIVABLE.subCode,
      subName: CHART_OF_ACCOUNTS.RECEIVABLE.subName,
      debit: totals.totalPagar,
      credit: 0.00
    });
  } else if (paymentMethod === 'card') {
    rows.push({
      code: CHART_OF_ACCOUNTS.BANK_CARDS.code,
      accountName: CHART_OF_ACCOUNTS.BANK_CARDS.name,
      subCode: CHART_OF_ACCOUNTS.BANK_CARDS.subCode,
      subName: CHART_OF_ACCOUNTS.BANK_CARDS.subName,
      debit: totals.totalPagar,
      credit: 0.00
    });
  } else {
    rows.push({
      code: CHART_OF_ACCOUNTS.CASH.code,
      accountName: CHART_OF_ACCOUNTS.CASH.name,
      subCode: CHART_OF_ACCOUNTS.CASH.subCode,
      subName: CHART_OF_ACCOUNTS.CASH.subName,
      debit: totals.totalPagar,
      credit: 0.00
    });
  }

  if (totals.retencion1 > 0) {
    rows.push({
      code: CHART_OF_ACCOUNTS.RETENTION_ASSET.code,
      accountName: CHART_OF_ACCOUNTS.RETENTION_ASSET.name,
      subCode: CHART_OF_ACCOUNTS.RETENTION_ASSET.subCode,
      subName: CHART_OF_ACCOUNTS.RETENTION_ASSET.subName,
      debit: totals.retencion1,
      credit: 0.00
    });
  }

  rows.push({
    code: CHART_OF_ACCOUNTS.SALES_REVENUE.code,
    accountName: CHART_OF_ACCOUNTS.SALES_REVENUE.name,
    subCode: CHART_OF_ACCOUNTS.SALES_REVENUE.subCode,
    subName: CHART_OF_ACCOUNTS.SALES_REVENUE.subName,
    debit: 0.00,
    credit: totals.baseGravada
  });

  rows.push({
    code: CHART_OF_ACCOUNTS.IVA_DEBIT.code,
    accountName: CHART_OF_ACCOUNTS.IVA_DEBIT.name,
    subCode: CHART_OF_ACCOUNTS.IVA_DEBIT.subCode,
    subName: CHART_OF_ACCOUNTS.IVA_DEBIT.subName,
    debit: 0.00,
    credit: totals.ivaDebito
  });

  const totalDebit = roundCurrency(rows.reduce((acc, r) => acc + r.debit, 0));
  const totalCredit = roundCurrency(rows.reduce((acc, r) => acc + r.credit, 0));
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.009;

  const docTypeName = docType === 'CCF' ? 'Comprobante de Crédito Fiscal' : 'Factura Consumidor Final';
  const customerLabel = docType === 'CCF' ? customer.businessName : (customer.name || 'Consumidor Final');
  let paymentText = 'al contado en efectivo';
  if (paymentMethod === 'card') paymentText = 'mediante tarjeta de crédito/débito';
  if (paymentMethod === 'credit') paymentText = `a crédito comercial (${creditTerms || 'plazo regular'})`;

  let glosa = `Venta de mercaderías (muebles y electrodomésticos) ${paymentText} según ${docTypeName} N° ${voucherNumber} a favor de "${customerLabel}".`;
  if (totals.retencion1 > 0) {
    glosa += ` Incluye retención del 1% de IVA por calificación de Gran Contribuyente.`;
  }

  return {
    id: `entry-${entryNumber}-${Date.now()}`,
    entryNumber,
    timestamp: timestamp || new Date().toISOString(),
    voucherNumber,
    docType,
    customerLabel,
    paymentMethod,
    rows,
    totalDebit,
    totalCredit,
    isBalanced,
    glosa
  };
}

/**
 * Calcula el resumen acumulado del Libro Diario.
 */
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

/**
 * Genera el Libro Mayor estructurado en Cuentas "T".
 */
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
 * Balance de comprobación.
 */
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

/**
 * Estado de resultados.
 */
export function generateIncomeStatement(journalEntries = []) {
  const accounts = generateTAccounts(journalEntries);
  const revenueAccounts = accounts.filter(acc => acc.type === 'INGRESOS');
  const costAccounts = accounts.filter(acc => acc.type === 'COSTOS');
  const expenseAccounts = accounts.filter(acc => acc.type === 'GASTOS');

  const sumBalances = list => roundCurrency(list.reduce((sum, acc) => sum + acc.saldoNatural, 0));

  const totalRevenue = sumBalances(revenueAccounts);
  const totalCost = sumBalances(costAccounts);
  const totalExpense = sumBalances(expenseAccounts);

  return {
    revenueAccounts,
    costAccounts,
    expenseAccounts,
    totalRevenue,
    totalCost,
    totalExpense,
    utilidadNeta: roundCurrency(totalRevenue - totalCost - totalExpense)
  };
}

/**
 * Balance general.
 */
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
  const totalEquity = roundCurrency(totalEquityDirect + income.utilidadNeta);
  const totalLiabilitiesAndEquity = roundCurrency(totalLiabilities + totalEquity);

  return {
    assets,
    liabilities,
    equityAccounts,
    utilidadNeta: income.utilidadNeta,
    totalAssets,
    totalLiabilities,
    totalEquityDirect,
    totalEquity,
    totalLiabilitiesAndEquity,
    balanced: Math.abs(totalAssets - totalLiabilitiesAndEquity) < 0.009
  };
}

/**
 * Resumen de Liquidación Tributaria de IVA (Formulario F-07 El Salvador).
 */
export function generateF07Summary(sales = []) {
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

  const totalVentasGravadas = roundCurrency(ventasConsumidorFinal + ventasContribuyentes);
  const totalDebitoFiscal = roundCurrency(debitoConsumidorFinal + debitoContribuyentes);
  const impuestoNetoAPagar = roundCurrency(Math.max(0, totalDebitoFiscal - totalRetenciones1));

  return {
    ventasConsumidorFinal,
    debitoConsumidorFinal,
    ventasContribuyentes,
    debitoContribuyentes,
    totalVentasGravadas,
    totalDebitoFiscal,
    totalRetenciones1,
    impuestoNetoAPagar
  };
}