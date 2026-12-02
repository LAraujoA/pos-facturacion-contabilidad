/**
 * Cliente HTTP de la API (Express + SQL Server).
 * El frontend opera automáticamente en modo localStorage si la API no responde.
 */
import { INITIAL_PRODUCTS } from './catalog.js';

const BASE_URL = String(globalThis.PERLA_API_URL || '').replace(/\/$/, '');

export const api = {
  enabled: Boolean(BASE_URL),
  online: false,
  baseUrl: BASE_URL || '(modo local)'
};

async function request(path, options = {}) {
  if (!BASE_URL) throw new Error('API no configurada');

  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.message || `HTTP ${response.status}`);
  }
  return payload;
}

const docTypeFromApi = tipo => (String(tipo) === '03' ? 'CCF' : 'FAC');

function mapCustomer(row = {}) {
  return {
    name: row.Nombre || 'Consumidor Final',
    businessName: row.RazonSocial || '',
    docNumber: row.Dui || '',
    nrc: row.Nrc || '',
    nit: row.Nit || '',
    giro: row.Giro || '',
    address: row.Direccion || ''
  };
}

function mapTotals(row = {}) {
  return {
    baseGravada: Number(row.BaseGravada) || 0,
    ivaDebito: Number(row.IvaDebito) || 0,
    subtotalConIva: Number(row.SubtotalConIva) || 0,
    retencion1: Number(row.Retencion1) || 0,
    totalPagar: Number(row.TotalPagar) || 0
  };
}

export function mapProductFromApi(row = {}) {
  const local = INITIAL_PRODUCTS.find(p => p.code === row.Codigo);
  return {
    id: Number(row.ProductoId),
    productoId: Number(row.ProductoId),
    code: row.Codigo,
    name: row.Nombre,
    description: row.Descripcion || local?.description || '',
    category: row.Categoria,
    price: Number(row.PrecioBase) || 0,
    cost: Number(row.CostoUnitario) || 0,
    stock: Number(row.Stock) || 0,
    icon: local?.icon || 'box',
    image: row.ImagenUrl || local?.image || '',
    warranty: row.Garantia || local?.warranty || ''
  };
}

function mapSaleFromApi(row = {}, items = []) {
  return {
    id: Number(row.VentaId),
    ventaId: Number(row.VentaId),
    voucherNumber: row.NumeroControl,
    dteUUID: row.DteUuid,
    docType: docTypeFromApi(row.TipoDte),
    paymentMethod: row.FormaPago || 'cash',
    customer: mapCustomer(row),
    items: items.map(item => ({
      id: Number(item.ProductoId),
      code: item.Codigo,
      name: item.Nombre,
      quantity: Number(item.Cantidad),
      price: Number(item.PrecioUnitario),
      lineBase: Number(item.LineBase),
      lineIva: Number(item.LineIva),
      lineTotal: Number(item.LineTotal)
    })),
    totals: mapTotals(row),
    timestamp: row.FechaEmision,
    isSimulado: Boolean(row.EsSimulado),
    status: row.Estado
  };
}

function mapJournalFromApi(rows = []) {
  const entries = new Map();

  rows.forEach(row => {
    const key = row.AsientoId;
    if (!entries.has(key)) {
      entries.set(key, {
        id: `entry-${key}`,
        entryNumber: Number(row.NumeroAsiento),
        timestamp: row.Fecha,
        voucherNumber: row.NumeroControl || '',
        docType: docTypeFromApi(row.TipoDte || '01'),
        customerLabel: row.RazonSocial || row.Nombre || 'Consumidor Final',
        paymentMethod: row.FormaPago || 'cash',
        glosa: row.Glosa,
        rows: [],
        totalDebit: Number(row.TotalDebe) || 0,
        totalCredit: Number(row.TotalHaber) || 0,
        isBalanced: Boolean(row.Cuadrado)
      });
    }

    entries.get(key).rows.push({
      code: row.CuentaCodigo,
      accountName: row.CuentaNombre || row.CuentaCodigo,
      subCode: row.SubCodigo,
      subName: row.SubNombre || row.CuentaNombre || row.CuentaCodigo,
      debit: Number(row.Debe) || 0,
      credit: Number(row.Haber) || 0
    });
  });

  return [...entries.values()].sort((a, b) => b.entryNumber - a.entryNumber);
}

api.getProducts = async () => {
  const { data } = await request('/api/productos');
  return data.map(mapProductFromApi);
};

api.getSales = async () => {
  const { data } = await request('/api/ventas');
  return data.map(row => mapSaleFromApi(row));
};

api.getSale = async id => {
  const { data } = await request(`/api/ventas/${encodeURIComponent(id)}`);
  return mapSaleFromApi(data.venta, data.items);
};

api.getJournal = async () => {
  const { data } = await request('/api/asientos');
  return mapJournalFromApi(data);
};

api.createCustomer = async payload => {
  const { data } = await request('/api/clientes', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return data;
};

/**
 * El POST /api/ventas responde { ok, ventaId, numeroControl }, sin envolver en data.
 * Leer .data dejaba el resultado en undefined: el POS guardaba otra venta local
 * y descontaba el inventario otra vez.
 */
export function saleResultFromPayload(payload = {}) {
  const body = payload.data && payload.data.ventaId != null ? payload.data : payload;
  const ventaId = body.ventaId;
  const numeroControl = body.numeroControl;
  if (ventaId == null || numeroControl == null || numeroControl === '') {
    throw new Error('La API no devolvió ventaId y numeroControl.');
  }
  return { ventaId, numeroControl };
}

api.createSale = async payload => {
  const response = await request('/api/ventas', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return saleResultFromPayload(response);
};

api.restockProduct = async (productoId, cantidad) => {
  const { data } = await request(`/api/productos/${encodeURIComponent(productoId)}/reabastecer`, {
    method: 'POST',
    body: JSON.stringify({ cantidad })
  });
  return data;
};

api.getClosures = async () => {
  const { data } = await request('/api/cierres');
  return data || [];
};

api.closePeriod = async payload => {
  const { data } = await request('/api/cierres', {
    method: 'POST',
    body: JSON.stringify(payload)
  });
  return data;
};