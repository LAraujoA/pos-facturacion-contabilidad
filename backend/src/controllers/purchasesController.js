import { getPool, sql } from '../data/database.js';
import { roundCurrency } from '../services/taxService.js';
import { ACCOUNTS, insertJournalEntryTx } from '../services/accountingService.js';
import { formatDbError, validatePositiveNumber } from '../services/validationService.js';

export async function getPurchases() {
  const pool = await getPool();
  const res = await pool.request().query(`
    SELECT c.*, p.nombre AS proveedor_nombre, p.nrc AS proveedor_nrc, p.nit AS proveedor_nit
    FROM Compras c
    INNER JOIN Proveedores p ON c.id_proveedor = p.id_proveedor
    ORDER BY c.fecha DESC
  `);
  return { status: 200, data: res.recordset };
}

export async function createPurchase(body) {
  const { id_proveedor, numero_ccf, condicion_pago = 'credit', aplicar_percepcion = false, items = [] } = body || {};

  if (!id_proveedor || !numero_ccf || !numero_ccf.trim() || !items || items.length === 0) {
    return {
      status: 400,
      data: { error: 'Selecciona un proveedor, ingresa el número de CCF y agrega al menos un artículo.' },
    };
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  try {
    const cleanCcf = numero_ccf.trim().toUpperCase();
    await transaction.begin();

    const provRes = await new sql.Request(transaction)
      .input('idProv', sql.Int, Number(id_proveedor))
      .query('SELECT * FROM Proveedores WHERE id_proveedor = @idProv');
    const proveedor = provRes.recordset[0];
    if (!proveedor) throw new Error('El proveedor seleccionado no existe.');

    // Validar que no se registre duplicado el mismo CCF del mismo proveedor
    const dupCcf = await new sql.Request(transaction)
      .input('idProv', sql.Int, Number(id_proveedor))
      .input('ccf', sql.VarChar, cleanCcf)
      .query('SELECT id_compra FROM Compras WHERE id_proveedor = @idProv AND UPPER(numero_ccf) = @ccf');

    if (dupCcf.recordset[0]) {
      throw new Error(`El Comprobante de Crédito Fiscal "${cleanCcf}" ya fue registrado anteriormente para "${proveedor.nombre}".`);
    }

    let baseNeta = 0;
    const processedItems = [];

    for (const item of items) {
      const cant = validatePositiveNumber(item.cantidad, 'Cantidad');
      const costoUnit = roundCurrency(validatePositiveNumber(item.costo_unitario, 'Costo Unitario Neto'));

      const prodRes = await new sql.Request(transaction)
        .input('idP', sql.VarChar, item.id_producto)
        .query('SELECT * FROM Productos WHERE id = @idP');
      const prod = prodRes.recordset[0];
      if (!prod) throw new Error('El producto seleccionado no existe en el catálogo.');

      const subtotal = roundCurrency(cant * costoUnit);
      baseNeta = roundCurrency(baseNeta + subtotal);

      processedItems.push({
        id_producto: prod.id,
        nombre: prod.name,
        cantidad: cant,
        costo_unitario: costoUnit,
        subtotal,
        stock_anterior: prod.stock,
        stock_nuevo: prod.stock + cant,
      });
    }

    const ivaCredito = roundCurrency(baseNeta * 0.13);
    const ivaPercibido = aplicar_percepcion && baseNeta >= 100 ? roundCurrency(baseNeta * 0.01) : 0;
    const totalCompra = roundCurrency(baseNeta + ivaCredito + ivaPercibido);
    const saldoPendiente = condicion_pago === 'credit' ? totalCompra : 0;

    const cReq = new sql.Request(transaction);
    cReq.input('ccf', sql.VarChar, cleanCcf);
    cReq.input('idProv', sql.Int, Number(id_proveedor));
    cReq.input('cond', sql.VarChar, condicion_pago);
    cReq.input('base', sql.Decimal(12, 2), baseNeta);
    cReq.input('iva', sql.Decimal(12, 2), ivaCredito);
    cReq.input('perc', sql.Decimal(12, 2), ivaPercibido);
    cReq.input('tot', sql.Decimal(12, 2), totalCompra);
    cReq.input('saldo', sql.Decimal(12, 2), saldoPendiente);

    const cIns = await cReq.query(`
      INSERT INTO Compras (numero_ccf, id_proveedor, condicion_pago, base_neta, iva_credito, iva_percibido, total_compra, saldo_pendiente)
      OUTPUT INSERTED.*
      VALUES (@ccf, @idProv, @cond, @base, @iva, @perc, @tot, @saldo)
    `);
    const compra = cIns.recordset[0];

    for (const it of processedItems) {
      const dReq = new sql.Request(transaction);
      dReq.input('idC', sql.Int, compra.id_compra);
      dReq.input('idP', sql.VarChar, it.id_producto);
      dReq.input('cant', sql.Int, it.cantidad);
      dReq.input('costo', sql.Decimal(12, 2), it.costo_unitario);
      dReq.input('sub', sql.Decimal(12, 2), it.subtotal);
      dReq.input('sAnt', sql.Int, it.stock_anterior);
      dReq.input('sNvo', sql.Int, it.stock_nuevo);
      dReq.input('ccf', sql.VarChar, cleanCcf);

      await dReq.query(`
        INSERT INTO DetalleCompras (id_compra, id_producto, cantidad, costo_unitario, subtotal)
        VALUES (@idC, @idP, @cant, @costo, @sub);

        UPDATE Productos SET stock = @sNvo, cost = @costo WHERE id = @idP;

        INSERT INTO MovimientosKardex (id_producto, tipo_movimiento, documento_ref, cantidad, stock_anterior, stock_nuevo, costo_unitario)
        VALUES (@idP, 'ENTRADA', @ccf, @cant, @sAnt, @sNvo, @costo);
      `);
    }

    const ctaAbono = condicion_pago === 'cash' ? ACCOUNTS.CASH : ACCOUNTS.SUPPLIERS;
    const journalEntry = await insertJournalEntryTx(transaction, {
      voucherNumber: cleanCcf,
      docType: 'COMPRA-CCF',
      customerLabel: proveedor.nombre,
      paymentMethod: condicion_pago,
      glosa: `Compra de mercaderías s/CCF N° ${cleanCcf} a "${proveedor.nombre}" (${condicion_pago === 'cash' ? 'al contado' : 'al crédito'}).`,
      lines: [
        { cuenta: ACCOUNTS.INVENTORY, debe: baseNeta, haber: 0 },
        { cuenta: ACCOUNTS.IVA_CREDIT, debe: ivaCredito, haber: 0 },
        { cuenta: ACCOUNTS.IVA_PERCEPCION, debe: ivaPercibido, haber: 0 },
        { cuenta: ctaAbono, debe: 0, haber: totalCompra },
      ],
    });

    await transaction.commit();
    return { status: 201, data: { compra, journalEntry } };
  } catch (err) {
    if (transaction._aborted === false) await transaction.rollback();
    return { status: 400, data: { error: formatDbError(err) } };
  }
}