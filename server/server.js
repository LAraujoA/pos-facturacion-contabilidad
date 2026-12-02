/**
 * API mínima — POS Perla de Oriente
 *
 * El navegador NO habla con SQL Server directamente.
 *Esta API es el intermediario:
 *
 *   index.html / app.js  ---HTTP--->  esta API  ---TDS--->  SQL Server
 *
 * Antes de correr:
 *   1) Ejecutar db/schema.sql en SQL Server (SSMS o sqlcmd).
 *   2) Copiar .env.example a .env y ajustar la contraseña.
 *   3) npm install && npm start
 */
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const sql = require('mssql');

const app = express();
app.use(cors());
app.use(express.json());

const dbConfig = {
  server: process.env.DB_SERVER || 'localhost',
  port: Number(process.env.DB_PORT) || 1433,
  database: process.env.DB_NAME || 'PerlaDeOriente',
  user: process.env.DB_USER || 'sa',
  password: process.env.DB_PASSWORD || '',
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_CERT !== 'false',
    enableArithAbort: true
  },
  pool: { max: 10, min: 0, idleTimeoutMillis: 30000 }
};

let poolPromise;

function getPool() {
  if (!poolPromise) {
    poolPromise = new sql.ConnectionPool(dbConfig)
      .connect()
      .then(pool => {
        console.log(`[DB] Conectado a ${dbConfig.server}/${dbConfig.database}`);
        return pool;
      })
      .catch(err => {
        poolPromise = undefined;
        throw err;
      });
  }
  return poolPromise;
}

function sendError(res, err) {
  console.error('[ERROR]', err);
  const status = err.status || 500;
  res.status(status).json({
    ok: false,
    message: err.originalError?.message || err.message || 'Error interno'
  });
}

function onlyDigits(value = '') {
  return String(value ?? '').replace(/\D/g, '');
}

function isValidDui(value) {
  const d = onlyDigits(value);
  if (d.length !== 9) return false;
  const weights = [9, 8, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((acc, w, i) => acc + Number(d[i]) * w, 0);
  return (10 - (sum % 10)) % 10 === Number(d[8]);
}

function isValidNit(value) {
  const d = onlyDigits(value);
  return d.length === 14 || isValidDui(d);
}

/** Convierte el array JSON en el TVP dbo.VentaItemDto que espera el SP. */
function buildItemsTable(items) {
  const table = new sql.Table('dbo.VentaItemDto');
  table.columns.add('ProductoId', sql.Int, { nullable: false });
  table.columns.add('Cantidad', sql.Int, { nullable: false });

  for (const item of items) {
    table.rows.add(Number(item.productoId ?? item.ProductoId), Number(item.cantidad ?? item.Cantidad));
  }
  return table;
}


// Raíz informativa (para no confundir "Cannot GET /" con un error de BD)
app.get('/', (_req, res) => {
  res.json({
    ok: true,
    message: 'API POS Perla De Oriente',
    health: '/health'
  });
});

// Health check
app.get('/health', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query('SELECT DB_NAME() AS db, GETDATE() AS serverTime;');
    res.json({ ok: true, db: result.recordset[0].db, serverTime: result.recordset[0].serverTime });
  } catch (err) {
    sendError(res, err);
  }
});

// Catálogo
app.get('/api/productos', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT ProductoId, Codigo, Nombre, Descripcion, Categoria,
             PrecioBase, CostoUnitario, Stock, Garantia
      FROM dbo.Productos
      WHERE Activo = 1
      ORDER BY Categoria, Nombre;
    `);
    res.json({ ok: true, data: result.recordset });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/clientes', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT ClienteId, Nombre, RazonSocial, Dui, Nit, Nrc, Giro,
             Direccion, EsGranContribuyente
      FROM dbo.Clientes
      ORDER BY RazonSocial, Nombre;
    `);
    res.json({ ok: true, data: result.recordset });
  } catch (err) {
    sendError(res, err);
  }
});

// Crea/actualiza el cliente del ticket y devuelve su ClienteId.
app.post('/api/clientes', async (req, res) => {
  try {
    const {
      tipoDte,
      nombre,
      razonSocial,
      dui,
      nit,
      nrc,
      giro,
      direccion,
      esGranContribuyente = false
    } = req.body || {};

    const isCCF = String(tipoDte) === '03';
    const pool = await getPool();
    let clienteId;

    if (isCCF) {
      const nitDigits = onlyDigits(nit);
      const nrcDigits = onlyDigits(nrc);
      if (!razonSocial || !String(razonSocial).trim()) {
        return res.status(400).json({ ok: false, message: 'La razón social es obligatoria para CCF.' });
      }
      if (!isValidNit(nitDigits)) {
        return res.status(400).json({ ok: false, message: 'NIT inválido (14 dígitos o DUI válido de 9).' });
      }
      if (!nrcDigits || nrcDigits.length > 8) {
        return res.status(400).json({ ok: false, message: 'NRC inválido (1 a 8 dígitos).' });
      }

      const existing = await pool.request()
        .input('Nit', sql.VarChar(14), nitDigits)
        .query('SELECT ClienteId FROM dbo.Clientes WHERE Nit = @Nit;');

      if (existing.recordset.length) {
        clienteId = existing.recordset[0].ClienteId;
        await pool.request()
          .input('ClienteId', sql.Int, clienteId)
          .input('RazonSocial', sql.NVarChar(200), String(razonSocial).trim())
          .input('Nrc', sql.VarChar(8), nrcDigits)
          .input('Giro', sql.NVarChar(200), giro || null)
          .input('Direccion', sql.NVarChar(250), direccion || null)
          .input('EsGran', sql.Bit, Boolean(esGranContribuyente))
          .query(`
            UPDATE dbo.Clientes
               SET RazonSocial = @RazonSocial, Nrc = @Nrc, Giro = @Giro,
                   Direccion = @Direccion, EsGranContribuyente = @EsGran
             WHERE ClienteId = @ClienteId;
          `);
      } else {
        const inserted = await pool.request()
          .input('RazonSocial', sql.NVarChar(200), String(razonSocial).trim())
          .input('Nit', sql.VarChar(14), nitDigits)
          .input('Nrc', sql.VarChar(8), nrcDigits)
          .input('Giro', sql.NVarChar(200), giro || null)
          .input('Direccion', sql.NVarChar(250), direccion || null)
          .input('EsGran', sql.Bit, Boolean(esGranContribuyente))
          .query(`
            INSERT dbo.Clientes
              (RazonSocial, Nit, Nrc, Giro, Direccion, EsGranContribuyente)
            OUTPUT INSERTED.ClienteId
            VALUES (@RazonSocial, @Nit, @Nrc, @Giro, @Direccion, @EsGran);
          `);
        clienteId = inserted.recordset[0].ClienteId;
      }
    } else {
      const duiDigits = onlyDigits(dui);
      if (duiDigits && !isValidDui(duiDigits)) {
        return res.status(400).json({ ok: false, message: 'DUI inválido (9 dígitos + verificador).' });
      }
      const nombreFinal = String(nombre || '').trim() || 'Cliente Mostrador / Consumidor Final';

      if (duiDigits) {
        const existing = await pool.request()
          .input('Dui', sql.VarChar(9), duiDigits)
          .query('SELECT ClienteId FROM dbo.Clientes WHERE Dui = @Dui;');

        if (existing.recordset.length) {
          clienteId = existing.recordset[0].ClienteId;
          await pool.request()
            .input('ClienteId', sql.Int, clienteId)
            .input('Nombre', sql.NVarChar(150), nombreFinal)
            .query('UPDATE dbo.Clientes SET Nombre = @Nombre WHERE ClienteId = @ClienteId;');
        } else {
          const inserted = await pool.request()
            .input('Nombre', sql.NVarChar(150), nombreFinal)
            .input('Dui', sql.VarChar(9), duiDigits)
            .query(`
              INSERT dbo.Clientes (Nombre, Dui)
              OUTPUT INSERTED.ClienteId
              VALUES (@Nombre, @Dui);
            `);
          clienteId = inserted.recordset[0].ClienteId;
        }
      } else if (nombreFinal === 'Cliente Mostrador / Consumidor Final') {
        const defaultClient = await pool.request()
          .query(`SELECT TOP 1 ClienteId FROM dbo.Clientes WHERE Nombre = N'Consumidor Final';`);
        clienteId = defaultClient.recordset[0]?.ClienteId;

        if (!clienteId) {
          const inserted = await pool.request()
            .input('Nombre', sql.NVarChar(150), nombreFinal)
            .query(`
              INSERT dbo.Clientes (Nombre)
              OUTPUT INSERTED.ClienteId
              VALUES (@Nombre);
            `);
          clienteId = inserted.recordset[0].ClienteId;
        }
      } else {
        const inserted = await pool.request()
          .input('Nombre', sql.NVarChar(150), nombreFinal)
          .query(`
            INSERT dbo.Clientes (Nombre)
            OUTPUT INSERTED.ClienteId
            VALUES (@Nombre);
          `);
        clienteId = inserted.recordset[0].ClienteId;
      }
    }

    res.status(201).json({ ok: true, data: { clienteId } });
  } catch (err) {
    sendError(res, err);
  }
});

//
// Facturación: llama al SP que hace TODO en una transacción
//
app.post('/api/ventas', async (req, res) => {
  try {
    const {
      tipoDte,
      clienteId,
      formaPago,
      plazoCredito = null,
      esSimulado = true,
      items
    } = req.body || {};

    if (!['01', '03'].includes(String(tipoDte))) {
      return res.status(400).json({ ok: false, message: 'tipoDte debe ser 01 o 03.' });
    }
    if (!['cash', 'card', 'credit'].includes(String(formaPago))) {
      return res.status(400).json({ ok: false, message: 'formaPago debe ser cash, card o credit.' });
    }
    if (!Number.isInteger(Number(clienteId)) || Number(clienteId) <= 0) {
      return res.status(400).json({ ok: false, message: 'clienteId inválido.' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ ok: false, message: 'El carrito está vacío.' });
    }

    for (const item of items) {
      const id = Number(item.productoId ?? item.ProductoId);
      const qty = Number(item.cantidad ?? item.Cantidad);
      if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ ok: false, message: 'Items inválidos: productoId y cantidad deben ser enteros positivos.' });
      }
    }

    const pool = await getPool();
    const request = pool.request();

    request.input('TipoDte', sql.Char(2), String(tipoDte));
    request.input('ClienteId', sql.Int, Number(clienteId));
    request.input('FormaPago', sql.VarChar(10), String(formaPago));
    request.input('PlazoCredito', sql.NVarChar(50), plazoCredito);
    request.input('EsSimulado', sql.Bit, Boolean(esSimulado));
    request.input('Items', buildItemsTable(items));

    request.output('NuevaVentaId', sql.BigInt);
    request.output('NumeroControl', sql.NVarChar(40));

    await assertPeriodOpen(pool);

    const result = await request.execute('dbo.sp_RegistrarVenta');

    res.status(201).json({
      ok: true,
      ventaId: result.output.NuevaVentaId,
      numeroControl: result.output.NumeroControl
    });
  } catch (err) {
    sendError(res, err);
  }
});


app.get('/api/ventas', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT v.VentaId, v.NumeroControl, v.DteUuid, v.TipoDte, v.FormaPago,
             v.PlazoCredito, c.RazonSocial, c.Nombre, c.Dui, c.Nit, c.Nrc,
             c.Giro, c.Direccion,
             v.BaseGravada, v.IvaDebito, v.SubtotalConIva, v.Retencion1,
             v.TotalPagar, v.FechaEmision, v.EsSimulado, v.Estado
      FROM dbo.Ventas v
      JOIN dbo.Clientes c ON c.ClienteId = v.ClienteId
      ORDER BY v.FechaEmision DESC;
    `);
    res.json({ ok: true, data: result.recordset });
  } catch (err) {
    sendError(res, err);
  }
});

// Detalle completo de una venta: cabecera + artículos (para el comprobante).
app.get('/api/ventas/:id', async (req, res) => {
  try {
    const ventaId = Number(req.params.id);
    if (!Number.isInteger(ventaId) || ventaId <= 0) {
      return res.status(400).json({ ok: false, message: 'VentaId inválido.' });
    }

    const pool = await getPool();
    const request = pool.request().input('VentaId', sql.BigInt, ventaId);

    const venta = await request.query(`
      SELECT v.VentaId, v.NumeroControl, v.DteUuid, v.TipoDte, v.FormaPago,
             v.PlazoCredito, c.RazonSocial, c.Nombre, c.Dui, c.Nit, c.Nrc,
             c.Giro, c.Direccion,
             v.BaseGravada, v.IvaDebito, v.SubtotalConIva, v.Retencion1,
             v.TotalPagar, v.FechaEmision, v.EsSimulado, v.Estado
      FROM dbo.Ventas v
      JOIN dbo.Clientes c ON c.ClienteId = v.ClienteId
      WHERE v.VentaId = @VentaId;
    `);

    if (!venta.recordset.length) {
      return res.status(404).json({ ok: false, message: 'Venta no encontrada.' });
    }

    const items = await pool.request()
      .input('VentaId', sql.BigInt, ventaId)
      .query(`
        SELECT d.ProductoId, p.Codigo, p.Nombre, d.Cantidad,
               d.PrecioUnitario, d.LineBase, d.LineIva, d.LineTotal
        FROM dbo.VentaDetalles d
        JOIN dbo.Productos p ON p.ProductoId = d.ProductoId
        WHERE d.VentaId = @VentaId
        ORDER BY d.VentaDetalleId;
      `);

    res.json({ ok: true, data: { venta: venta.recordset[0], items: items.recordset } });
  } catch (err) {
    sendError(res, err);
  }
});

async function assertPeriodOpen(pool) {
  const result = await pool.request().query(`
    SELECT 1 AS Cerrado
    FROM dbo.CierresPeriodo
    WHERE CAST(GETDATE() AS DATE) BETWEEN FechaDesde AND FechaHasta;
  `);
  if (result.recordset.length) {
    const err = new Error('El período está cerrado. No se permiten movimientos con fecha dentro del período cerrado.');
    err.status = 409;
    throw err;
  }
}

app.get('/api/cierres', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT FechaDesde, FechaHasta, CerradoEn
      FROM dbo.CierresPeriodo;
    `);
    res.json({ ok: true, data: result.recordset });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/cierres', async (req, res) => {
  try {
    const fechaDesde = String(req.body?.fechaDesde || '').slice(0, 10);
    const fechaHasta = String(req.body?.fechaHasta || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaDesde) || !/^\d{4}-\d{2}-\d{2}$/.test(fechaHasta) || fechaDesde > fechaHasta) {
      return res.status(400).json({ ok: false, message: 'El período de cierre no es válido.' });
    }

    const pool = await getPool();
    const existing = await pool.request().query('SELECT FechaDesde, FechaHasta FROM dbo.CierresPeriodo WHERE Id = 1;');
    if (existing.recordset.length) {
      return res.status(409).json({
        ok: false,
        message: 'El período ya fue cerrado. El cierre se registra una sola vez.',
        data: existing.recordset[0]
      });
    }

    await pool.request()
      .input('FechaDesde', sql.Date, fechaDesde)
      .input('FechaHasta', sql.Date, fechaHasta)
      .query(`
        INSERT dbo.CierresPeriodo (Id, FechaDesde, FechaHasta)
        VALUES (1, @FechaDesde, @FechaHasta);
      `);

    res.status(201).json({ ok: true, data: { fechaDesde, fechaHasta } });
  } catch (err) {
    if (err.number === 2627 || err.number === 2601) {
      err.status = 409;
      err.message = 'El período ya fue cerrado. El cierre se registra una sola vez.';
    }
    sendError(res, err);
  }
});

app.post('/api/productos/:id/reabastecer', async (req, res) => {
  try {
    const productoId = Number(req.params.id);
    const cantidad = Number(req.body?.cantidad);
    if (!Number.isInteger(productoId) || productoId <= 0 || !Number.isInteger(cantidad) || cantidad <= 0) {
      return res.status(400).json({ ok: false, message: 'Producto o cantidad inválidos.' });
    }

    const pool = await getPool();
    await assertPeriodOpen(pool);

    const updated = await pool.request()
      .input('ProductoId', sql.Int, productoId)
      .input('Cantidad', sql.Int, cantidad)
      .query(`
        UPDATE dbo.Productos
           SET Stock = Stock + @Cantidad
         WHERE ProductoId = @ProductoId AND Activo = 1;

        IF @@ROWCOUNT = 0
          THROW 50014, 'Producto no encontrado.', 1;

        INSERT dbo.MovimientosInventario
          (ProductoId, Tipo, Cantidad, CostoUnitario, StockPosterior, DocumentoRef)
        SELECT p.ProductoId, 'COMPRA', @Cantidad, p.CostoUnitario, p.Stock,
               CONCAT(N'RESTOCK-', p.Codigo)
        FROM dbo.Productos p
        WHERE p.ProductoId = @ProductoId;

        SELECT ProductoId, Stock, CostoUnitario FROM dbo.Productos WHERE ProductoId = @ProductoId;
      `);

    res.status(201).json({ ok: true, data: updated.recordset[0] });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/asientos', async (_req, res) => {
  try {
    const pool = await getPool();
    const result = await pool.request().query(`
      SELECT a.AsientoId, a.NumeroAsiento, a.Fecha, a.Glosa,
             a.TotalDebe, a.TotalHaber, a.Cuadrado,
             v.NumeroControl, v.TipoDte, v.FormaPago,
             l.Linea, l.CuentaCodigo, l.SubCodigo, l.Debe, l.Haber,
             cc.Nombre AS CuentaNombre, cc.SubNombre
      FROM dbo.AsientosContables a
      JOIN dbo.AsientoLineas l ON l.AsientoId = a.AsientoId
      JOIN dbo.CuentasContables cc
        ON cc.Codigo = l.CuentaCodigo AND cc.SubCodigo = l.SubCodigo
      LEFT JOIN dbo.Ventas v ON v.VentaId = a.VentaId
      ORDER BY a.NumeroAsiento, l.Linea;
    `);
    res.json({ ok: true, data: result.recordset });
  } catch (err) {
    sendError(res, err);
  }
});

const PORT = Number(process.env.PORT) || 3000;
app.listen(PORT, () => {
  console.log(`[API] Escuchando en http://localhost:${PORT}`);
});
