/**
 * Enrutador API REST — Comercial Perla de Oriente S.A. de C.V.
 */

import { loginUser, getUsers, createUser, updateUserPasswordOrStatus } from '../controllers/authController.js';
import { getProducts, getProductById, restockProduct, createProduct } from '../controllers/productsController.js';
import { getSales, getSaleById, createSale, payCreditSale } from '../controllers/salesController.js';
import {
  getJournal,
  getTAccounts,
  getF07TaxReturn,
  getCatalogoCuentas,
  getBalanceSheet,
  createManualJournalEntry,
} from '../controllers/accountingController.js';
import { getPurchases, createPurchase } from '../controllers/purchasesController.js';
import { getPool } from '../data/database.js';

export async function handleApiRoute(req, body) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const method = req.method.toUpperCase();

  // --- AUTENTICACIÓN Y GESTIÓN DE USUARIOS ---
  if (method === 'POST' && pathname === '/api/auth/login') {
    return await loginUser(body);
  }

  if (method === 'GET' && pathname === '/api/users') {
    return await getUsers();
  }

  if (method === 'POST' && pathname === '/api/users') {
    return await createUser(body);
  }

  const matchUser = pathname.match(/^\/api\/users\/([^/]+)$/);
  if (matchUser && method === 'PUT') {
    return await updateUserPasswordOrStatus(matchUser[1], body);
  }

  // --- EMPRESA, CLIENTES Y PROVEEDORES ---
  if (method === 'GET' && pathname === '/api/config') {
    const pool = await getPool();
    const res = await pool.request().query('SELECT TOP 1 * FROM ConfiguracionEmpresa');
    return { status: 200, data: res.recordset[0] };
  }

  if (method === 'GET' && pathname === '/api/customers') {
    const pool = await getPool();
    const res = await pool.request().query('SELECT * FROM Clientes WHERE activo = 1 ORDER BY id_cliente ASC');
    return { status: 200, data: res.recordset };
  }

  if (method === 'GET' && pathname === '/api/suppliers') {
    const pool = await getPool();
    const res = await pool.request().query('SELECT * FROM Proveedores WHERE activo = 1 ORDER BY id_proveedor ASC');
    return { status: 200, data: res.recordset };
  }

  // --- PRODUCTOS ---
  if (method === 'GET' && pathname === '/api/products') {
    return await getProducts();
  }

  if (method === 'POST' && pathname === '/api/products') {
    return await createProduct(body);
  }

  const matchProd = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (matchProd && method === 'GET') {
    return await getProductById(matchProd[1]);
  }

  const matchRestock = pathname.match(/^\/api\/products\/([^/]+)\/restock$/);
  if (matchRestock && method === 'POST') {
    const id = matchRestock[1];
    const delta = body && body.delta ? Number(body.delta) : 5;
    return await restockProduct(id, delta);
  }

  // --- VENTAS Y ABONOS A CRÉDITO ---
  if (method === 'GET' && pathname === '/api/sales') {
    return await getSales();
  }

  if (method === 'POST' && pathname === '/api/sales') {
    return await createSale(body);
  }

  const matchSale = pathname.match(/^\/api\/sales\/([^/]+)$/);
  if (matchSale && method === 'GET') {
    return await getSaleById(matchSale[1]);
  }

  const matchPayCredit = pathname.match(/^\/api\/sales\/([^/]+)\/pay$/);
  if (matchPayCredit && method === 'POST') {
    return await payCreditSale(matchPayCredit[1], body);
  }

  // --- COMPRAS A PROVEEDORES (CRÉDITO FISCAL) ---
  if (method === 'GET' && pathname === '/api/purchases') {
    return await getPurchases();
  }

  if (method === 'POST' && pathname === '/api/purchases') {
    return await createPurchase(body);
  }

  // --- CONTABILIDAD (CATÁLOGO OFICIAL, DIARIO, CUENTAS T, BALANCE Y F-07) ---
  if (method === 'GET' && pathname === '/api/accounting/accounts') {
    return await getCatalogoCuentas();
  }

  if (method === 'GET' && pathname === '/api/accounting/journal') {
    return await getJournal();
  }

  if (method === 'POST' && pathname === '/api/accounting/journal') {
    return await createManualJournalEntry(body);
  }

  if (method === 'GET' && pathname === '/api/accounting/t-accounts') {
    return await getTAccounts();
  }

  if (method === 'GET' && pathname === '/api/accounting/balance') {
    return await getBalanceSheet();
  }

  if (method === 'GET' && pathname === '/api/accounting/f-07') {
    return await getF07TaxReturn();
  }

  return {
    status: 404,
    data: { error: `Ruta no encontrada: ${method} ${pathname}` },
  };
}