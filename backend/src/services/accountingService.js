import { roundCurrency } from './taxService.js';
import { sql } from '../data/database.js';

export const ACCOUNTS = {
  CASH: '110101',           // Caja General
  BANKS: '110103',          // Bancos / Tarjetas POS
  RECEIVABLE: '110201',     // Cuentas por cobrar clientes
  INVENTORY: '110401',      // Mercaderías para la venta
  IVA_CREDIT: '110801',     // Crédito Fiscal sobre Compras - IVA
  IVA_PERCEPCION: '110901', // IVA Percibido del 1%
  IVA_RETENTION: '110902',  // Retenciones del 1% (Gran Contribuyente)
  SUPPLIERS: '210101',      // Proveedores Locales
  IVA_DEBIT: '210801',      // Débito Fiscal sobre Ventas - IVA (13%)
  SALES_EXPENSE: '410231',  // Otros Gastos de Venta
  ADMIN_EXPENSE: '410334',  // Otros Gastos de Administración
  COST_OF_SALES: '410501',  // Costo de lo vendido
  SALES_CASH: '510201',     // Ventas al Contado
  SALES_CREDIT: '510202',   // Ventas al Crédito
};

// Inserta partida doble en SQL Server validando sumas iguales
export async function insertJournalEntryTx(transaction, { voucherNumber, docType, customerLabel, paymentMethod, glosa, lines }) {
  const totalDebit = roundCurrency(lines.reduce((s, l) => s + Number(l.debe || 0), 0));
  const totalCredit = roundCurrency(lines.reduce((s, l) => s + Number(l.haber || 0), 0));

  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new Error(`Partida descuadrada: Debe ($${totalDebit}) != Haber ($${totalCredit})`);
  }

  const countRes = await new sql.Request(transaction).query('SELECT ISNULL(MAX(entry_number), 0) + 1 AS nextNum FROM PartidasContables');
  const entryNumber = countRes.recordset[0].nextNum;

  const pReq = new sql.Request(transaction);
  pReq.input('num', sql.Int, entryNumber);
  pReq.input('vouch', sql.VarChar, voucherNumber || null);
  pReq.input('doc', sql.VarChar, docType || null);
  pReq.input('cust', sql.NVarChar, customerLabel || null);
  pReq.input('pay', sql.VarChar, paymentMethod || null);
  pReq.input('deb', sql.Decimal(12, 2), totalDebit);
  pReq.input('cred', sql.Decimal(12, 2), totalCredit);
  pReq.input('glosa', sql.NVarChar, glosa);

  const ins = await pReq.query(`
    INSERT INTO PartidasContables (entry_number, voucher_number, doc_type, customer_label, payment_method, total_debit, total_credit, glosa)
    OUTPUT INSERTED.*
    VALUES (@num, @vouch, @doc, @cust, @pay, @deb, @cred, @glosa)
  `);
  const partida = ins.recordset[0];

  for (const l of lines) {
    const d = roundCurrency(l.debe || 0);
    const h = roundCurrency(l.haber || 0);
    if (d === 0 && h === 0) continue;

    const dReq = new sql.Request(transaction);
    dReq.input('idP', sql.Int, partida.id_partida);
    dReq.input('cta', sql.VarChar, l.cuenta);
    dReq.input('debe', sql.Decimal(12, 2), d);
    dReq.input('haber', sql.Decimal(12, 2), h);
    await dReq.query('INSERT INTO DetallePartidas (id_partida, codigo_cuenta, debe, haber) VALUES (@idP, @cta, @debe, @haber)');
  }

  return partida;
}

export function generateTAccountsFromRows(rows = []) {
  const map = {};
  rows.forEach((r) => {
    const key = r.codigo_cuenta;
    if (!map[key]) {
      map[key] = {
        code: key,
        name: r.nombre_cuenta,
        subName: r.nombre_mayor || r.nombre_cuenta,
        debits: [],
        credits: [],
        totalDebit: 0,
        totalCredit: 0,
        saldoDeudor: 0,
        saldoAcreedor: 0,
      };
    }
    if (Number(r.debe) > 0) {
      map[key].debits.push({
        entryNumber: r.entry_number,
        voucherNumber: r.voucher_number,
        amount: Number(r.debe),
        date: r.fecha,
      });
      map[key].totalDebit = roundCurrency(map[key].totalDebit + Number(r.debe));
    }
    if (Number(r.haber) > 0) {
      map[key].credits.push({
        entryNumber: r.entry_number,
        voucherNumber: r.voucher_number,
        amount: Number(r.haber),
        date: r.fecha,
      });
      map[key].totalCredit = roundCurrency(map[key].totalCredit + Number(r.haber));
    }
  });

  return Object.values(map)
    .map((acc) => {
      if (acc.totalDebit >= acc.totalCredit) {
        acc.saldoDeudor = roundCurrency(acc.totalDebit - acc.totalCredit);
        acc.saldoAcreedor = 0;
      } else {
        acc.saldoAcreedor = roundCurrency(acc.totalCredit - acc.totalDebit);
        acc.saldoDeudor = 0;
      }
      return acc;
    })
    .sort((a, b) => a.code.localeCompare(b.code));
}