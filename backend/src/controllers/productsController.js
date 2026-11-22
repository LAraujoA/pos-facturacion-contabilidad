import { getPool, sql } from '../data/database.js';
import { formatDbError, validatePositiveNumber } from '../services/validationService.js';

export async function getProducts() {
  const pool = await getPool();
  const res = await pool.request().query('SELECT * FROM Productos WHERE activo = 1 ORDER BY code ASC');
  return { status: 200, data: res.recordset };
}

export async function getProductById(id) {
  const pool = await getPool();
  const res = await pool.request().input('id', sql.VarChar, id).query('SELECT * FROM Productos WHERE id = @id');
  if (!res.recordset[0]) return { status: 404, data: { error: 'Producto no encontrado en el catálogo.' } };
  return { status: 200, data: res.recordset[0] };
}

export async function createProduct(body) {
  const { code, name, description, category, cost, price, stock, icon, warranty } = body || {};

  if (!code || !code.trim() || !name || !name.trim() || !category) {
    return {
      status: 400,
      data: { error: 'El código SKU, el nombre del artículo y la categoría son obligatorios.' },
    };
  }

  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  try {
    const cleanCode = code.trim().toUpperCase();
    const cleanName = name.trim();
    const unitCost = validatePositiveNumber(cost, 'Costo Neto');
    const unitPrice = validatePositiveNumber(price, 'Precio de Venta Neto');
    const initialStock = Number(stock) || 0;

    if (initialStock < 0) {
      throw new Error('El stock inicial no puede ser negativo.');
    }

    if (unitPrice < unitCost) {
      throw new Error(`El precio de venta ($${unitPrice.toFixed(2)}) no puede ser menor al costo ($${unitCost.toFixed(2)}).`);
    }

    await transaction.begin();

    // 1. Validar duplicación de SKU antes de insertar
    const dupCode = await new sql.Request(transaction)
      .input('code', sql.VarChar, cleanCode)
      .query('SELECT code, name FROM Productos WHERE UPPER(code) = @code');

    if (dupCode.recordset[0]) {
      throw new Error(`El código SKU "${cleanCode}" ya pertenece al artículo "${dupCode.recordset[0].name}". Usa un código nuevo.`);
    }

    // 2. Validar duplicación de Nombre exacto
    const dupName = await new sql.Request(transaction)
      .input('name', sql.NVarChar, cleanName)
      .query('SELECT code FROM Productos WHERE LOWER(name) = LOWER(@name)');

    if (dupName.recordset[0]) {
      throw new Error(`Ya existe un producto registrado con el nombre "${cleanName}" (SKU: ${dupName.recordset[0].code}).`);
    }

    const id = `prod-${Date.now()}`;
    const req = new sql.Request(transaction);
    req.input('id', sql.VarChar, id);
    req.input('code', sql.VarChar, cleanCode);
    req.input('name', sql.NVarChar, cleanName);
    req.input('desc', sql.NVarChar, description?.trim() || '');
    req.input('cat', sql.NVarChar, category.trim());
    req.input('cost', sql.Decimal(12, 2), unitCost);
    req.input('price', sql.Decimal(12, 2), unitPrice);
    req.input('stock', sql.Int, initialStock);
    req.input('icon', sql.VarChar, icon || 'box');
    req.input('warranty', sql.NVarChar, warranty?.trim() || '1 año de garantía');

    const ins = await req.query(`
      INSERT INTO Productos (id, code, name, description, category, cost, price, stock, icon, warranty)
      OUTPUT INSERTED.*
      VALUES (@id, @code, @name, @desc, @cat, @cost, @price, @stock, @icon, @warranty)
    `);

    if (initialStock > 0) {
      const kReq = new sql.Request(transaction);
      kReq.input('idP', sql.VarChar, id);
      kReq.input('cant', sql.Int, initialStock);
      kReq.input('costo', sql.Decimal(12, 2), unitCost);
      await kReq.query(`
        INSERT INTO MovimientosKardex (id_producto, tipo_movimiento, documento_ref, cantidad, stock_anterior, stock_nuevo, costo_unitario)
        VALUES (@idP, 'ENTRADA', 'INV-INICIAL', @cant, 0, @cant, @costo)
      `);
    }

    await transaction.commit();
    return { status: 201, data: ins.recordset[0] };
  } catch (err) {
    if (transaction._aborted === false) await transaction.rollback();
    return { status: 400, data: { error: formatDbError(err) } };
  }
}

export async function restockProduct(id, delta = 5) {
  const pool = await getPool();
  const transaction = new sql.Transaction(pool);

  try {
    const cantidad = validatePositiveNumber(delta, 'Cantidad a reabastecer');
    await transaction.begin();

    const curRes = await new sql.Request(transaction)
      .input('id', sql.VarChar, id)
      .query('SELECT * FROM Productos WHERE id = @id');
    const prod = curRes.recordset[0];
    if (!prod) throw new Error('Producto no encontrado en inventario.');

    const stockNuevo = prod.stock + cantidad;
    const updRes = await new sql.Request(transaction)
      .input('id', sql.VarChar, id)
      .input('stock', sql.Int, stockNuevo)
      .query('UPDATE Productos SET stock = @stock OUTPUT INSERTED.* WHERE id = @id');

    const kReq = new sql.Request(transaction);
    kReq.input('idP', sql.VarChar, id);
    kReq.input('cant', sql.Int, cantidad);
    kReq.input('sAnt', sql.Int, prod.stock);
    kReq.input('sNvo', sql.Int, stockNuevo);
    kReq.input('costo', sql.Decimal(12, 2), prod.cost);

    await kReq.query(`
      INSERT INTO MovimientosKardex (id_producto, tipo_movimiento, documento_ref, cantidad, stock_anterior, stock_nuevo, costo_unitario)
      VALUES (@idP, 'AJUSTE', 'REABASTECIMIENTO', @cant, @sAnt, @sNvo, @costo)
    `);

    await transaction.commit();
    return { status: 200, data: updRes.recordset[0] };
  } catch (err) {
    if (transaction._aborted === false) await transaction.rollback();
    return { status: 400, data: { error: formatDbError(err) } };
  }
}