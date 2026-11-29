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

/**
 * Clasificación de las cuentas del plan contable de SQL Server.
 * Se usa para los reportes cuando la API no envía el tipo de cuenta.
 */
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
  '2108|210801': { type: 'PASIVO', normalBalance: 'ACREEDOR' },
  '2109|210901': { type: 'PASIVO', normalBalance: 'ACREEDOR' },
  '2110|211001': { type: 'PASIVO', normalBalance: 'ACREEDOR' },
  '1501|150101': { type: 'ACTIVO', normalBalance: 'DEUDOR' },
  '1501|150102': { type: 'ACTIVO', normalBalance: 'ACREEDOR' },
  '3101|310101': { type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  '3102|310201': { type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  '3103|310301': { type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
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
 * Plan de cuentas del Libro Mayor (esquemas T) de Comercial Perla de Oriente.
 * Respeta el orden y la numeración del libro mayor de la empresa.
 * La cuenta 1101|110100 es un resumen de Caja (110101) y Bancos (110102),
 * por eso no recibe asientos propios: consolida ambas subcuentas.
 */
export const LIBRO_MAYOR_CHART = [
  { numero: 1, code: '1101', subCode: '110100', name: 'Efectivo y equivalentes', subName: 'Resumen de caja y bancos', type: 'ACTIVO', normalBalance: 'DEUDOR', incluye: ['110101', '110102'] },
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
  { numero: 16, code: '7102', subCode: '710101', name: 'Gastos de ventas', subName: 'Gastos comerciales', type: 'GASTOS', normalBalance: 'DEUDOR' },
  { numero: 17, code: '2108', subCode: '210801', name: 'Retenciones por pagar', subName: 'Retención 1% a Hacienda', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 18, code: '2110', subCode: '211001', name: 'Obligaciones laborales por pagar', subName: 'Sueldos y prestaciones', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 19, code: '3102', subCode: '310201', name: 'Pérdidas y ganancias', subName: 'Cuenta de cierre', type: 'PATRIMONIO', normalBalance: 'ACREEDOR' },
  { numero: 20, code: '1105', subCode: '110503', name: 'Impuestos pagados por anticipado', subName: 'Anticipo de impuestos', type: 'ACTIVO', normalBalance: 'DEUDOR' },
  { numero: 21, code: '1501', subCode: '150102', name: 'Depreciación acumulada', subName: 'Cuenta contraactivo', type: 'ACTIVO', normalBalance: 'ACREEDOR' },
  { numero: 22, code: '2109', subCode: '210901', name: 'Impuestos por pagar', subName: 'Impuestos retenidos', type: 'PASIVO', normalBalance: 'ACREEDOR' },
  { numero: 23, code: '3103', subCode: '310301', name: 'Utilidad del ejercicio', subName: 'Resultado del periodo', type: 'PATRIMONIO', normalBalance: 'ACREEDOR' }
];

/**
 * Genera la partida de diario contable a partir de una venta realizada.
 * Valida rigurosamente la partida doble: Suma Debe === Suma Haber.
 */
export function createJournalEntry(sale, entryNumber) {
  const { voucherNumber, docType, totals, customer, timestamp, paymentMethod = 'cash', creditTerms } = sale;
  const rows = [];

  // 1. DEBE: Determinación de la cuenta deudora según forma de pago
  if (paymentMethod === 'credit') {
    // Venta a crédito: Cuentas por cobrar
    rows.push({
      code: CHART_OF_ACCOUNTS.RECEIVABLE.code,
      accountName: CHART_OF_ACCOUNTS.RECEIVABLE.name,
      subCode: CHART_OF_ACCOUNTS.RECEIVABLE.subCode,
      subName: CHART_OF_ACCOUNTS.RECEIVABLE.subName,
      debit: totals.totalPagar,
      credit: 0.00
    });
  } else if (paymentMethod === 'card') {
    // Venta con tarjeta débito/crédito
    rows.push({
      code: CHART_OF_ACCOUNTS.BANK_CARDS.code,
      accountName: CHART_OF_ACCOUNTS.BANK_CARDS.name,
      subCode: CHART_OF_ACCOUNTS.BANK_CARDS.subCode,
      subName: CHART_OF_ACCOUNTS.BANK_CARDS.subName,
      debit: totals.totalPagar,
      credit: 0.00
    });
  } else {
    // Venta en efectivo (Caja General)
    rows.push({
      code: CHART_OF_ACCOUNTS.CASH.code,
      accountName: CHART_OF_ACCOUNTS.CASH.name,
      subCode: CHART_OF_ACCOUNTS.CASH.subCode,
      subName: CHART_OF_ACCOUNTS.CASH.subName,
      debit: totals.totalPagar,
      credit: 0.00
    });
  }

  // 2. DEBE: Si hubo retención del 1% por Gran Contribuyente, se registra como Activo (Anticipo de Impuesto)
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

  // 3. HABER: Ingreso neto por venta de mercadería (Base gravada)
  rows.push({
    code: CHART_OF_ACCOUNTS.SALES_REVENUE.code,
    accountName: CHART_OF_ACCOUNTS.SALES_REVENUE.name,
    subCode: CHART_OF_ACCOUNTS.SALES_REVENUE.subCode,
    subName: CHART_OF_ACCOUNTS.SALES_REVENUE.subName,
    debit: 0.00,
    credit: totals.baseGravada
  });

  // 4. HABER: Pasivo de Débito Fiscal IVA cobrado al cliente (13%)
  rows.push({
    code: CHART_OF_ACCOUNTS.IVA_DEBIT.code,
    accountName: CHART_OF_ACCOUNTS.IVA_DEBIT.name,
    subCode: CHART_OF_ACCOUNTS.IVA_DEBIT.subCode,
    subName: CHART_OF_ACCOUNTS.IVA_DEBIT.subName,
    debit: 0.00,
    credit: totals.ivaDebito
  });

  // Cálculo y validación de sumas iguales
  const totalDebit = roundCurrency(rows.reduce((acc, r) => acc + r.debit, 0));
  const totalCredit = roundCurrency(rows.reduce((acc, r) => acc + r.credit, 0));
  const isBalanced = Math.abs(totalDebit - totalCredit) < 0.009;

  // Elaboración de la glosa contable profesional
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
 * Calcula el resumen acumulado del Libro Diario (Balance de Comprobación rápido)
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
 * Genera el Libro Mayor estructurado en Cuentas "T" a partir de todos los asientos del Libro Diario.
 * Permite a estudiantes y docentes visualizar la mayorización con sus saldos deudores o acreedores.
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

  // Determinar saldos finales de cada Cuenta T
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
 * Arma el Libro Mayor en esquemas T usando el plan completo de 23 cuentas.
 * Las cuentas sin movimiento se devuelven igualmente, con saldos en cero,
 * para que el libro siempre "abarque todas las cuentas" de la empresa.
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

/**
 * Balance de comprobación: sumas de debe/haber y saldos por cuenta.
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
 * Estado de resultados: ingresos - costos - gastos = utilidad del ejercicio.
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
 * Balance general: activo = pasivo + patrimonio (incluye la utilidad del ejercicio).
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
 * Genera el Resumen de Liquidación Tributaria de IVA (Simulador de Formulario F-07 de El Salvador)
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
