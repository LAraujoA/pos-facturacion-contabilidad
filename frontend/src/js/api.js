/**
 * Cliente API REST — Comercial Perla de Oriente S.A. de C.V.
 */

const API_BASE = window.location.hostname
  ? `${window.location.protocol}//${window.location.hostname}:3000/api`
  : 'http://localhost:3000/api';

class ApiService {
  constructor() {
    this.isBackendOnline = false;
    this.onStatusChange = null;
  }

  async checkStatus() {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1500);
      const res = await fetch(`${API_BASE}/products`, { signal: controller.signal });
      clearTimeout(timeoutId);
      this.isBackendOnline = res.ok;
    } catch {
      this.isBackendOnline = false;
    }

    if (typeof this.onStatusChange === 'function') {
      this.onStatusChange(this.isBackendOnline);
    }
    return this.isBackendOnline;
  }

  async request(endpoint, options = {}) {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Error en la petición al servidor');
    }
    return data;
  }

  // --- AUTENTICACIÓN Y USUARIOS ---
  login(email, password) {
    return this.request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  getUsers() {
    return this.request('/users');
  }

  createUser(userData) {
    return this.request('/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  }

  updateUser(id, payload) {
    return this.request(`/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // --- EMPRESA, CLIENTES Y PROVEEDORES ---
  getCompanyConfig() {
    return this.request('/config');
  }

  getCustomers() {
    return this.request('/customers');
  }

  getSuppliers() {
    return this.request('/suppliers');
  }

  // --- PRODUCTOS E INVENTARIO ---
  getProducts() {
    return this.request('/products');
  }

  createProduct(productData) {
    return this.request('/products', {
      method: 'POST',
      body: JSON.stringify(productData),
    });
  }

  restockProduct(id, delta = 5) {
    return this.request(`/products/${id}/restock`, {
      method: 'POST',
      body: JSON.stringify({ delta }),
    });
  }

  // --- VENTAS, CRÉDITOS Y ABONOS ---
  getSales() {
    return this.request('/sales');
  }

  getSaleById(id) {
    return this.request(`/sales/${id}`);
  }

  createSale(saleData) {
    return this.request('/sales', {
      method: 'POST',
      body: JSON.stringify(saleData),
    });
  }

  payCreditSale(id, paymentData) {
    return this.request(`/sales/${id}/pay`, {
      method: 'POST',
      body: JSON.stringify(paymentData),
    });
  }

  // --- COMPRAS A PROVEEDORES ---
  getPurchases() {
    return this.request('/purchases');
  }

  createPurchase(purchaseData) {
    return this.request('/purchases', {
      method: 'POST',
      body: JSON.stringify(purchaseData),
    });
  }

  // --- CONTABILIDAD ---
  getAccountsCatalog() {
    return this.request('/accounting/accounts');
  }

  async getJournalEntries() {
    const json = await this.request('/accounting/journal');
    return json.entries || [];
  }

  createManualEntry(entryData) {
    return this.request('/accounting/journal', {
      method: 'POST',
      body: JSON.stringify(entryData),
    });
  }

  getTAccounts() {
    return this.request('/accounting/t-accounts');
  }

  getBalanceSheet() {
    return this.request('/accounting/balance');
  }

  getF07Summary() {
    return this.request('/accounting/f-07');
  }
}

export const api = new ApiService();