import { getPool, sql } from '../data/database.js';
import {
  calculateInvoiceTotals,
  generateVoucherNumber,
  generateDTEUUID,
  validateCustomerData,
  roundCurrency,
} from '../services/taxService.js';
import { ACCOUNTS, insertJournalEntryTx } from '../services/accountingService.js';

export async function getSales() {
  const pool = await getPool();
  const res = await pool.request().query('SELECT * FROM Ventas ORDER BY fecha DESC');
  const formatted = res.recordset.map((v) => ({
    id: v.id,
    voucherNumber: v.voucher_number,
    dteUUID: v.dte_uuid,
    docType: v.doc_type,
    paymentMethod: v.payment_method,
    creditTerms: v.credit_terms,
    customer: {
      name: v.receptor_nombre,
      docNumber: v.receptor_doc,
      businessName: v.receptor_nombre,
      nrc: v.receptor_nrc,
      nit: v.receptor_nit,
      giro: v.receptor_giro,
      address: v.receptor_direccion,
    },
    totals: {
      baseGravada: Number(v.base_gravada),
      ivaDebito: Number(v.iva_debito),
      subtotalConIva: Number(v.subtotal_con_iva),
      retencion1: Number(v.retencion_1),
      totalPagar: Number(v.total_pagar),
      saldoPendiente: Number(v.saldo_pendiente),
    },
    timestamp: v.fecha,
  }));
  return { status: 200, data: formatted };
}

export async function getSaleById(id) {
  const pool = await getPool();
  const [saleRes, itemsRes, abonosRes] = await Promise.all([
    pool.request().input('id', sql.VarChar, id).query('SELECT * FROM Ventas WHERE id = @id'),
    pool.request().input('id', sql.VarChar, id).query(`
      SELECT d.*, p.code, p.name, p.category, p.warranty
      FROM DetalleVentas d
      INNER JOIN Productos p ON d.id_producto = p.id
      WHERE d.id_venta = @id
    `),
    pool.request().input('id', sql.VarChar, id).query('SELECT * FROM AbonosClientes WHERE id_venta = @id ORDER BY fecha DESC'),
  ]);

  const v = saleRes.recordset[0];
  if (!v) return { status: 404, data: { error: 'Comprobante de venta no encontrado' } };

  return {
    status: 200,
    data: {
      id: v.id,
      voucherNumber: v.voucher_number,
      dteUUID: v.dte_uuid,
      docType: v.doc_type,
      paymentMethod: v.payment_method,
      creditTerms: v.credit_terms,
      customer: {
        name: v.receptor_nombre,
        docNumber: v.receptor_doc,
        businessName: v.receptor_nombre,
        nrc: v.receptor_nrc,
        nit: v.receptor_nit,
        giro: v.receptor_giro,
        address: v.receptor_direccion,
      },
      items: itemsRes.recordset.map((i) => ({
        id: i.id_producto,
        code: i.code,
        name: i.name,
        category: i.category,
        warranty: i.warranty,
        quantity: i.cantidad,
        price: Number(i.precio_unitario),
        lineBase: Number(i.base_linea),
        lineIva: Number(i.iva_linea),
        lineTotal: Number(i.total_linea),
      })),
      totals: {
        baseGravada: Number(v.base_gravada),
        ivaDebito: Number(v.iva_debito),
        subtotalConIva: Number(v.subtotal_con_iva),
        retencion1: Number(v.retencion_1),
        totalPagar: Number(v.total_pagar),
        saldoPendiente: Number(v.saldo_pendiente),
      },
      abonos: abonosRes.recordset,
      timestamp: v.fecha,
    },
  };
}

export async function createSale(body) {
  const { docType = 'FAC', customer = {}, items = [], applyRetention = false, paymentMethod = 'cash', creditTerms } = body;

  if (!items || items.length === 0) {
    return { status: 400, data: { error: 'El ticket de venta no contiene artículos' } };
  }

  const validation = validateCustomerData(docType, customer);
  if (!validation.isValid) {
    return { status: 400, data: { error: validation.errors[0], errors: validation.errors } };
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  try {
    await transaction.begin();

    let totalCost = 0;
    const verifiedItems = [];

    for (const item of items) {
      const pRes = await new sql.Request(transaction)
        .input('id', sql.VarChar, item.id)
        .query('SELECT * FROM Productos WHERE id = @id');
      const prod = pRes.recordset[0];
      if (!prod) throw new Error(`Producto "${item.name || item.id}" no encontrado`);
      if (prod.stock < item.quantity) {
        throw new Error(`Stock insuficiente para "${prod.name}". Disponible: ${prod.stock}`);
      }
      totalCost = roundCurrency(totalCost + Number(prod.cost) * Number(item.quantity));
      verifiedItems.push({ ...prod, quantity: Number(item.quantity), price: Number(prod.price), cost: Number(prod.cost) });
    }

    const totals = calculateInvoiceTotals(verifiedItems, applyRetention);
    const seqRes = await new sql.Request(transaction)
      .input('doc', sql.VarChar, docType)
      .query('SELECT COUNT(*) + 1 AS seq FROM Ventas WHERE doc_type = @doc');
    const voucherNumber = generateVoucherNumber(docType, seqRes.recordset[0].seq);
    const dteUUID = generateDTEUUID();
    const saleId = `sale-${Date.now()}`;

    const c = validation.sanitizedCustomer;
    const receptorNombre = docType === 'CCF' ? c.businessName : c.name || 'Consumidor Final';
    const saldoPendiente = paymentMethod === 'credit' ? totals.totalPagar : 0;

    // Si es CCF, guardar o actualizar cliente contribuyente en la tabla Clientes
    let clienteId = 1;
    if (docType === 'CCF' && c.nrc) {
      const existingCli = await new sql.Request(transaction)
        .input('nrc', sql.VarChar, c.nrc.trim())
        .query('SELECT id_cliente FROM Clientes WHERE nrc = @nrc');

      if (existingCli.recordset[0]) {
        clienteId = existingCli.recordset[0].id_cliente;
        await new sql.Request(transaction)
          .input('idC', sql.Int, clienteId)
          .input('nom', sql.NVarChar, receptorNombre)
          .input('nit', sql.VarChar, c.nit || null)
          .input('giro', sql.NVarChar, c.giro || null)
          .input('dir', sql.NVarChar, c.address || null)
          .input('gc', sql.Bit, applyRetention ? 1 : 0)
          .query(`
            UPDATE Clientes
            SET nombre = @nom, nit = @nit, giro = @giro, direccion = @dir, gran_contribuyente = @gc
            WHERE id_cliente = @idC
          `);
      } else {
        const insCli = await new sql.Request(transaction)
          .input('nom', sql.NVarChar, receptorNombre)
          .input('nit', sql.VarChar, c.nit || null)
          .input('nrc', sql.VarChar, c.nrc.trim())
          .input('giro', sql.NVarChar, c.giro || null)
          .input('dir', sql.NVarChar, c.address || null)
          .input('gc', sql.Bit, applyRetention ? 1 : 0)
          .query(`
            INSERT INTO Clientes (nombre, nit, nrc, giro, direccion, gran_contribuyente)
            OUTPUT INSERTED.id_cliente
            VALUES (@nom, @nit, @nrc, @giro, @dir, @gc)
          `);
        clienteId = insCli.recordset[0].id_cliente;
      }
    }

    const vReq = new sql.Request(transaction);
    vReq.input('id', sql.VarChar, saleId);
    vReq.input('vouch', sql.VarChar, voucherNumber);
    vReq.input('uuid', sql.VarChar, dteUUID);
    vReq.input('doc', sql.VarChar, docType);
    vReq.input('pay', sql.VarChar, paymentMethod);
    vReq.input('terms', sql.NVarChar, paymentMethod === 'credit' ? creditTerms || 'Crédito 30 días' : null);
    vReq.input('idCli', sql.Int, clienteId);
    vReq.input('recNom', sql.NVarChar, receptorNombre);
    vReq.input('recDoc', sql.VarChar, c.docNumber || null);
    vReq.input('recNrc', sql.VarChar, c.nrc || null);
    vReq.input('recNit', sql.VarChar, c.nit || null);
    vReq.input('recGiro', sql.NVarChar, c.giro || null);
    vReq.input('recDir', sql.NVarChar, c.address || null);
    vReq.input('base', sql.Decimal(12, 2), totals.baseGravada);
    vReq.input('iva', sql.Decimal(12, 2), totals.ivaDebito);
    vReq.input('sub', sql.Decimal(12, 2), totals.subtotalConIva);
    vReq.input('ret', sql.Decimal(12, 2), totals.retencion1);
    vReq.input('tot', sql.Decimal(12, 2), totals.totalPagar);
    vReq.input('saldo', sql.Decimal(12, 2), saldoPendiente);

    await vReq.query(`
      INSERT INTO Ventas (id, voucher_number, dte_uuid, doc_type, payment_method, credit_terms, id_cliente,
        receptor_nombre, receptor_doc, receptor_nrc, receptor_nit, receptor_giro, receptor_direccion,
        base_gravada, iva_debito, subtotal_con_iva, retencion_1, total_pagar, saldo_pendiente)
      VALUES (@id, @vouch, @uuid, @doc, @pay, @terms, @idCli,
        @recNom, @recDoc, @recNrc, @recNit, @recGiro, @recDir,
        @base, @iva, @sub, @ret, @tot, @saldo)
    `);

    for (const item of totals.items) {
      const stockNuevo = item.stock - item.quantity;
      const dReq = new sql.Request(transaction);
      dReq.input('idV', sql.VarChar, saleId);
      dReq.input('idP', sql.VarChar, item.id);
      dReq.input('cant', sql.Int, item.quantity);
      dReq.input('precio', sql.Decimal(12, 2), item.price);
      dReq.input('costo', sql.Decimal(12, 2), item.cost);
      dReq.input('base', sql.Decimal(12, 2), item.lineBase);
      dReq.input('iva', sql.Decimal(12, 2), item.lineIva);
      dReq.input('tot', sql.Decimal(12, 2), item.lineTotal);
      dReq.input('sAnt', sql.Int, item.stock);
      dReq.input('sNvo', sql.Int, stockNuevo);
      dReq.input('ref', sql.VarChar, voucherNumber);

      await dReq.query(`
        INSERT INTO DetalleVentas (id_venta, id_producto, cantidad, precio_unitario, costo_unitario, base_linea, iva_linea, total_linea)
        VALUES (@idV, @idP, @cant, @precio, @costo, @base, @iva, @tot);

        UPDATE Productos SET stock = @sNvo WHERE id = @idP;

        INSERT INTO MovimientosKardex (id_producto, tipo_movimiento, documento_ref, cantidad, stock_anterior, stock_nuevo, costo_unitario)
        VALUES (@idP, 'SALIDA', @ref, @cant, @sAnt, @sNvo, @costo);
      `);
    }

    const debitAccount =
      paymentMethod === 'credit' ? ACCOUNTS.RECEIVABLE : paymentMethod === 'card' ? ACCOUNTS.BANKS : ACCOUNTS.CASH;
    const revenueAccount = paymentMethod === 'credit' ? ACCOUNTS.SALES_CREDIT : ACCOUNTS.SALES_CASH;

    const journalEntry = await insertJournalEntryTx(transaction, {
      voucherNumber,
      docType,
      customerLabel: receptorNombre,
      paymentMethod,
      glosa: `Venta de mercaderías según ${docType} N° ${voucherNumber} a favor de "${receptorNombre}" (${paymentMethod}).`,
      lines: [
        { cuenta: debitAccount, debe: totals.totalPagar, haber: 0 },
        { cuenta: ACCOUNTS.IVA_RETENTION, debe: totals.retencion1, haber: 0 },
        { cuenta: revenueAccount, debe: 0, haber: totals.baseGravada },
        { cuenta: ACCOUNTS.IVA_DEBIT, debe: 0, haber: totals.ivaDebito },
        { cuenta: ACCOUNTS.COST_OF_SALES, debe: totalCost, haber: 0 },
        { cuenta: ACCOUNTS.INVENTORY, debe: 0, haber: totalCost },
      ],
    });

    await transaction.commit();

    return {
      status: 201,
      data: {
        sale: {
          id: saleId,
          voucherNumber,
          dteUUID,
          docType,
          customer: c,
          items: totals.items,
          totals,
          paymentMethod,
          timestamp: new Date().toISOString(),
        },
        journalEntry,
      },
    };
  } catch (err) {
    await transaction.rollback();
    return { status: 400, data: { error: err.message } };
  }
}

export async function payCreditSale(id, body) {
  const { amount, metodo = 'cash', notas } = body || {};
  const abono = roundCurrency(Number(amount));

  if (!abono || abono <= 0) {
    return { status: 400, data: { error: 'El monto del abono debe ser mayor a $0.00' } };
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  try {
    await transaction.begin();

    const sRes = await new sql.Request(transaction)
      .input('id', sql.VarChar, id)
      .query('SELECT * FROM Ventas WHERE id = @id');
    const venta = sRes.recordset[0];

    if (!venta) throw new Error('Comprobante de venta no encontrado');
    if (Number(venta.saldo_pendiente) <= 0) throw new Error('Esta factura ya está cancelada en su totalidad');
    if (abono > Number(venta.saldo_pendiente)) {
      throw new Error(`El abono ($${abono}) excede el saldo pendiente ($${venta.saldo_pendiente})`);
    }

    const nuevoSaldo = roundCurrency(Number(venta.saldo_pendiente) - abono);

    const aReq = new sql.Request(transaction);
    aReq.input('idV', sql.VarChar, id);
    aReq.input('monto', sql.Decimal(12, 2), abono);
    aReq.input('met', sql.VarChar, metodo);
    aReq.input('notas', sql.NVarChar, notas || 'Abono a cuenta por cobrar');
    aReq.input('saldo', sql.Decimal(12, 2), nuevoSaldo);

    await aReq.query(`
      INSERT INTO AbonosClientes (id_venta, monto, metodo, notas)
      VALUES (@idV, @monto, @met, @notas);

      UPDATE Ventas SET saldo_pendiente = @saldo WHERE id = @idV;
    `);

    const ctaIngreso = metodo === 'card' ? ACCOUNTS.BANKS : ACCOUNTS.CASH;
    const journalEntry = await insertJournalEntryTx(transaction, {
      voucherNumber: venta.voucher_number,
      docType: 'ABONO',
      customerLabel: venta.receptor_nombre,
      paymentMethod: metodo,
      glosa: `Abono recibido de "${venta.receptor_nombre}" aplicado a ${venta.voucher_number}. Saldo restante: $${nuevoSaldo.toFixed(2)}.`,
      lines: [
        { cuenta: ctaIngreso, debe: abono, haber: 0 },
        { cuenta: ACCOUNTS.RECEIVABLE, debe: 0, haber: abono },
      ],
    });

    await transaction.commit();
    return {
      status: 200,
      data: {
        id_venta: id,
        voucherNumber: venta.voucher_number,
        montoAbonado: abono,
        saldoPendiente: nuevoSaldo,
        journalEntry,
      },
    };
  } catch (err) {
    await transaction.rollback();
    return { status: 400, data: { error: err.message } };
  }
}