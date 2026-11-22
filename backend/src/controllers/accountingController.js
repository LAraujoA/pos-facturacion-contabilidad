import { getPool, sql } from '../data/database.js';
import { generateTAccountsFromRows, insertJournalEntryTx, ACCOUNTS } from '../services/accountingService.js';
import { roundCurrency } from '../services/taxService.js';

export async function getJournal() {
  const pool = await getPool();
  const res = await pool.request().query(`
    SELECT p.id_partida, p.entry_number, p.voucher_number, p.doc_type, p.customer_label, p.payment_method,
           p.total_debit, p.total_credit, p.glosa, p.fecha,
           d.codigo_cuenta, c.nombre AS nombre_cuenta, cp.nombre AS nombre_mayor, d.debe, d.haber
    FROM PartidasContables p
    INNER JOIN DetallePartidas d ON p.id_partida = d.id_partida
    INNER JOIN CatalogoCuentas c ON d.codigo_cuenta = c.codigo
    LEFT JOIN CatalogoCuentas cp ON c.codigo_padre = cp.codigo
    ORDER BY p.entry_number DESC, d.id_detalle ASC
  `);

  const grouped = {};
  res.recordset.forEach((r) => {
    if (!grouped[r.id_partida]) {
      grouped[r.id_partida] = {
        id: `entry-${r.id_partida}`,
        entryNumber: r.entry_number,
        voucherNumber: r.voucher_number,
        docType: r.doc_type,
        customerLabel: r.customer_label,
        paymentMethod: r.payment_method,
        totalDebit: Number(r.total_debit),
        totalCredit: Number(r.total_credit),
        isBalanced: Math.abs(Number(r.total_debit) - Number(r.total_credit)) < 0.01,
        glosa: r.glosa,
        timestamp: r.fecha,
        rows: [],
      };
    }
    grouped[r.id_partida].rows.push({
      code: r.codigo_cuenta,
      accountName: r.nombre_mayor || r.nombre_cuenta,
      subCode: r.codigo_cuenta,
      subName: r.nombre_cuenta,
      debit: Number(r.debe),
      credit: Number(r.haber),
    });
  });

  const entries = Object.values(grouped).sort((a, b) => b.entryNumber - a.entryNumber);
  const accumulatedDebit = roundCurrency(entries.reduce((s, e) => s + e.totalDebit, 0));
  const accumulatedCredit = roundCurrency(entries.reduce((s, e) => s + e.totalCredit, 0));

  return {
    status: 200,
    data: {
      entries,
      summary: {
        entryCount: entries.length,
        accumulatedDebit,
        accumulatedCredit,
        allBalanced: Math.abs(accumulatedDebit - accumulatedCredit) < 0.01,
        difference: roundCurrency(accumulatedDebit - accumulatedCredit),
      },
    },
  };
}

export async function getTAccounts() {
  const pool = await getPool();
  const res = await pool.request().query(`
    SELECT p.entry_number, p.voucher_number, p.fecha,
           d.codigo_cuenta, c.nombre AS nombre_cuenta, cp.nombre AS nombre_mayor, d.debe, d.haber
    FROM PartidasContables p
    INNER JOIN DetallePartidas d ON p.id_partida = d.id_partida
    INNER JOIN CatalogoCuentas c ON d.codigo_cuenta = c.codigo
    LEFT JOIN CatalogoCuentas cp ON c.codigo_padre = cp.codigo
  `);
  return { status: 200, data: generateTAccountsFromRows(res.recordset) };
}

export async function getF07TaxReturn() {
  const pool = await getPool();
  const [salesRes, purchRes] = await Promise.all([
    pool.request().query('SELECT doc_type, base_gravada, iva_debito, retencion_1 FROM Ventas'),
    pool.request().query('SELECT base_neta, iva_credito, iva_percibido FROM Compras'),
  ]);

  let ventasConsumidorFinal = 0;
  let debitoConsumidorFinal = 0;
  let ventasContribuyentes = 0;
  let debitoContribuyentes = 0;
  let totalRetenciones1 = 0;

  salesRes.recordset.forEach((s) => {
    if (s.doc_type === 'CCF') {
      ventasContribuyentes = roundCurrency(ventasContribuyentes + Number(s.base_gravada));
      debitoContribuyentes = roundCurrency(debitoContribuyentes + Number(s.iva_debito));
    } else {
      ventasConsumidorFinal = roundCurrency(ventasConsumidorFinal + Number(s.base_gravada));
      debitoConsumidorFinal = roundCurrency(debitoConsumidorFinal + Number(s.iva_debito));
    }
    totalRetenciones1 = roundCurrency(totalRetenciones1 + Number(s.retencion_1));
  });

  const creditoFiscalCompras = roundCurrency(purchRes.recordset.reduce((s, c) => s + Number(c.iva_credito), 0));
  const percepcionIva = roundCurrency(purchRes.recordset.reduce((s, c) => s + Number(c.iva_percibido), 0));
  const totalVentasGravadas = roundCurrency(ventasConsumidorFinal + ventasContribuyentes);
  const totalDebitoFiscal = roundCurrency(debitoConsumidorFinal + debitoContribuyentes);
  const impuestoNetoAPagar = roundCurrency(
    Math.max(0, totalDebitoFiscal - creditoFiscalCompras - percepcionIva - totalRetenciones1)
  );

  return {
    status: 200,
    data: {
      ventasConsumidorFinal,
      debitoConsumidorFinal,
      ventasContribuyentes,
      debitoContribuyentes,
      totalVentasGravadas,
      totalDebitoFiscal,
      creditoFiscalCompras,
      percepcionIva,
      totalRetenciones1,
      impuestoNetoAPagar,
    },
  };
}

export async function getCatalogoCuentas() {
  const pool = await getPool();
  const res = await pool.request().query('SELECT * FROM CatalogoCuentas ORDER BY codigo ASC');
  return { status: 200, data: res.recordset };
}
export async function getBalanceSheet() {
  const pool = await getPool();
  const res = await pool.request().query(`
    SELECT c.codigo, c.nombre, c.tipo, c.naturaleza,
           ISNULL(SUM(d.debe), 0) AS total_debe,
           ISNULL(SUM(d.haber), 0) AS total_haber
    FROM CatalogoCuentas c
    LEFT JOIN DetallePartidas d ON c.codigo = d.codigo_cuenta
    WHERE c.acepta_movimiento = 1
    GROUP BY c.codigo, c.nombre, c.tipo, c.naturaleza
    ORDER BY c.codigo ASC
  `);

  const saldos = {};
  let ingresos = 0;
  let costosGastos = 0;

  res.recordset.forEach((r) => {
    const debe = Number(r.total_debe);
    const haber = Number(r.total_haber);
    const saldo = r.naturaleza === 'DEUDORA' ? roundCurrency(debe - haber) : roundCurrency(haber - debe);
    saldos[r.codigo] = { codigo: r.codigo, nombre: r.nombre, tipo: r.tipo, saldo };

    if (r.tipo === 'RESULTADO_ACREEDOR') ingresos = roundCurrency(ingresos + saldo);
    if (r.tipo === 'RESULTADO_DEUDOR') costosGastos = roundCurrency(costosGastos + saldo);
  });

  const utilidadEjercicio = roundCurrency(ingresos - costosGastos);

  const activos = Object.values(saldos).filter((s) => s.tipo === 'ACTIVO' && Math.abs(s.saldo) > 0);
  const pasivos = Object.values(saldos).filter((s) => s.tipo === 'PASIVO' && Math.abs(s.saldo) > 0);
  const patrimonio = Object.values(saldos).filter((s) => s.tipo === 'PATRIMONIO' && Math.abs(s.saldo) > 0);

  const totalActivos = roundCurrency(activos.reduce((s, a) => s + a.saldo, 0));
  const totalPasivos = roundCurrency(pasivos.reduce((s, p) => s + p.saldo, 0));
  const totalPatrimonio = roundCurrency(patrimonio.reduce((s, pt) => s + pt.saldo, 0) + utilidadEjercicio);

  return {
    status: 200,
    data: {
      estadoResultados: {
        ingresos,
        costosGastos,
        utilidadEjercicio,
      },
      balanceGeneral: {
        activos,
        pasivos,
        patrimonio,
        utilidadEjercicio,
        totalActivos,
        totalPasivos,
        totalPatrimonio,
        totalPasivoMasPatrimonio: roundCurrency(totalPasivos + totalPatrimonio),
        ecuacionCuadrada: Math.abs(totalActivos - (totalPasivos + totalPatrimonio)) < 0.05,
      },
    },
  };
}

export async function createManualJournalEntry(body) {
  const { glosa, voucherNumber, lines = [] } = body || {};

  if (!glosa || !lines || lines.length < 2) {
    return {
      status: 400,
      data: { error: 'La partida manual requiere una glosa y al menos 2 líneas (Debe y Haber).' },
    };
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  try {
    await transaction.begin();
    const entry = await insertJournalEntryTx(transaction, {
      voucherNumber: voucherNumber || 'MANUAL',
      docType: 'MANUAL',
      customerLabel: 'Asiento Contable Manual',
      paymentMethod: 'manual',
      glosa: glosa.trim(),
      lines,
    });
    await transaction.commit();
    return { status: 201, data: entry };
  } catch (err) {
    await transaction.rollback();
    return { status: 400, data: { error: err.message } };
  }
}