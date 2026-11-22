import { TAX_CONFIG, calculateInvoiceTotals, formatCurrency, numberToWords } from './billing.js';
import { calculateLedgerTotals } from './accounting.js';
import { api } from './api.js';

class AppState {
  constructor() {
    this.currentUser = null;
    this.activeTab = 'pos';
    this.selectedCategory = 'Todos';
    this.searchQuery = '';
    this.docType = 'FAC';
    this.paymentMethod = 'cash';
    this.creditTerms = 'Crédito 30 días';
    this.applyRetention = false;

    this.customer = {
      name: '',
      docNumber: '',
      businessName: '',
      nrc: '',
      nit: '',
      giro: '',
      address: '',
    };

    this.cart = [];
    this.company = null;
    this.products = [];
    this.customers = [];
    this.suppliers = [];
    this.accountsCatalog = [];
    this.sales = [];
    this.purchases = [];
    this.journalEntries = [];
    this.users = [];
  }

  async loadAllFromDB() {
    const [company, products, customers, suppliers, accounts, sales, purchases, entries] = await Promise.all([
      api.getCompanyConfig(),
      api.getProducts(),
      api.getCustomers(),
      api.getSuppliers(),
      api.getAccountsCatalog(),
      api.getSales(),
      api.getPurchases(),
      api.getJournalEntries(),
    ]);

    this.company = company;
    this.products = products;
    this.customers = customers;
    this.suppliers = suppliers;
    this.accountsCatalog = accounts;
    this.sales = sales;
    this.purchases = purchases;
    this.journalEntries = entries;

    if (this.currentUser?.rol === 'ADMIN') {
      this.users = await api.getUsers();
    }
  }
}

const state = new AppState();

document.addEventListener('DOMContentLoaded', async () => {
  initLiveClock();
  initNavigation();
  initSearchAndFilters();
  initCustomerAndPaymentForm();
  initExtraForms();
  initModalEvents();
  initAuthEvents();

  api.onStatusChange = (isOnline) => updateApiStatusBadge(isOnline);
  await api.checkStatus();

  const savedUser = sessionStorage.getItem('po_active_user');
  if (savedUser) {
    await startAuthenticatedSession(JSON.parse(savedUser));
  }
});

function initAuthEvents() {
  const loginForm = document.getElementById('form-login');
  const errorBox = document.getElementById('login-error-box');

  loginForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox?.classList.add('hidden');
    const btn = document.getElementById('btn-login-submit');
    btn.disabled = true;
    btn.textContent = 'Verificando credenciales...';

    try {
      const email = document.getElementById('login-email').value;
      const password = document.getElementById('login-password').value;
      const { user } = await api.login(email, password);

      sessionStorage.setItem('po_active_user', JSON.stringify(user));
      await startAuthenticatedSession(user);
    } catch (err) {
      if (errorBox) {
        errorBox.textContent = err.message;
        errorBox.classList.remove('hidden');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'Iniciar Sesión';
    }
  });

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    sessionStorage.removeItem('po_active_user');
    state.currentUser = null;
    document.getElementById('login-screen')?.classList.remove('hidden');
    document.getElementById('login-password').value = '';
  });
}

async function startAuthenticatedSession(user) {
  state.currentUser = user;
  document.getElementById('login-screen')?.classList.add('hidden');

  const nameEl = document.getElementById('sidebar-user-name');
  const roleEl = document.getElementById('sidebar-user-role');
  const avatarEl = document.getElementById('sidebar-user-avatar');
  if (nameEl) nameEl.textContent = user.nombre;
  if (roleEl) roleEl.textContent = user.rol === 'ADMIN' ? 'Administrador' : 'Cajero';
  if (avatarEl) avatarEl.textContent = user.nombre.slice(0, 2).toUpperCase();

  const adminOnlyTabs = ['purchases', 'accounting', 't-accounts', 'statements', 'f07', 'users'];
  const isCashier = user.rol !== 'ADMIN';
  document.getElementById('sidebar-accounting-section')?.classList.toggle('hidden', isCashier);

  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    const tab = btn.getAttribute('data-nav-tab');
    btn.classList.toggle('hidden', isCashier && adminOnlyTabs.includes(tab));
  });

  await state.loadAllFromDB();
  updateCompanyHeader();
  populateSelectorsFromDB();
  switchTab('pos');
  renderAll();
}

function updateApiStatusBadge(isOnline) {
  const badge = document.getElementById('api-status-badge');
  if (!badge) return;
  if (isOnline) {
    badge.className = 'flex items-center gap-1.5 bg-emerald-950/60 text-emerald-400 border border-emerald-700/60 px-2.5 py-1 rounded-full text-[11px] font-semibold';
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span><span>Sistema en Línea</span>`;
  } else {
    badge.className = 'flex items-center gap-1.5 bg-rose-950/60 text-rose-400 border border-rose-700/60 px-2.5 py-1 rounded-full text-[11px] font-semibold';
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-400"></span><span>Sin Conexión</span>`;
  }
}

function updateCompanyHeader() {
  if (!state.company) return;
  const nameEl = document.getElementById('header-company-name');
  const metaEl = document.getElementById('header-company-meta');
  const branchEl = document.getElementById('header-branch-name');
  if (nameEl) nameEl.textContent = state.company.nombre_legal.toUpperCase();
  if (metaEl) metaEl.textContent = `NIT: ${state.company.nit} · NRC: ${state.company.nrc}`;
  if (branchEl) branchEl.textContent = state.company.sucursal || 'Sucursal Central San Miguel';
}

function populateSelectorsFromDB() {
  const ccfSelect = document.getElementById('cust-ccf-select');
  if (ccfSelect) {
    const contribuyentes = state.customers.filter((c) => c.nrc);
    ccfSelect.innerHTML =
      `<option value="">-- Seleccionar Contribuyente o escribir nuevo abajo --</option>` +
      contribuyentes.map((c) => `<option value="${c.id_cliente}">${c.nombre} (NRC: ${c.nrc})</option>`).join('');
  }

  const purchSupplier = document.getElementById('purch-supplier');
  if (purchSupplier) {
    purchSupplier.innerHTML = state.suppliers
      .map((s) => `<option value="${s.id_proveedor}">${s.nombre} (NRC: ${s.nrc})</option>`)
      .join('');
  }

  const purchProduct = document.getElementById('purch-product');
  if (purchProduct) {
    purchProduct.innerHTML = state.products
      .map((p) => `<option value="${p.id}">${p.code} — ${p.name}</option>`)
      .join('');
  }

  const movAccounts = state.accountsCatalog.filter((a) => a.acepta_movimiento);
  const optionsHtml = movAccounts.map((a) => `<option value="${a.codigo}">${a.codigo} - ${a.nombre}</option>`).join('');
  const debSel = document.getElementById('manual-debit-acc');
  const credSel = document.getElementById('manual-credit-acc');
  if (debSel) debSel.innerHTML = optionsHtml;
  if (credSel) credSel.innerHTML = optionsHtml;
}

function initLiveClock() {
  const clockEl = document.getElementById('live-clock');
  const update = () => {
    if (clockEl) clockEl.textContent = new Date().toLocaleTimeString('es-SV', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  };
  update();
  setInterval(update, 1000);
}

function initNavigation() {
  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.getAttribute('data-nav-tab')));
  });

  const syncBtn = document.getElementById('btn-sync-all');
  if (syncBtn) {
    syncBtn.addEventListener('click', async () => {
      await state.loadAllFromDB();
      populateSelectorsFromDB();
      renderAll();
      showToast('Información actualizada correctamente', 'success');
    });
  }
}

export async function switchTab(tabName) {
  state.activeTab = tabName;

  document.querySelectorAll('[data-nav-tab]').forEach((btn) => {
    const isCurrent = btn.getAttribute('data-nav-tab') === tabName;
    if (isCurrent) {
      btn.classList.add('bg-brand-navy', 'text-brand-pearl', 'font-semibold', 'shadow-sm');
      btn.classList.remove('text-slate-300', 'hover:bg-slate-800');
    } else {
      btn.classList.remove('bg-brand-navy', 'text-brand-pearl', 'font-semibold', 'shadow-sm');
      btn.classList.add('text-slate-300', 'hover:bg-slate-800');
    }
  });

  ['pos', 'accounting', 'sales', 'inventory', 'credits', 'purchases', 't-accounts', 'statements', 'f07', 'users'].forEach((sec) => {
    const el = document.getElementById(`view-${sec}`);
    if (el) el.classList.toggle('hidden', sec !== tabName);
  });

  if (tabName === 'pos') renderPosCatalog();
  if (tabName === 'accounting') renderAccountingView();
  if (tabName === 'sales') renderSalesView();
  if (tabName === 'inventory') renderInventoryView();
  if (tabName === 'credits') renderCreditsView();
  if (tabName === 'purchases') renderPurchasesView();
  if (tabName === 't-accounts') await renderTAccountsView();
  if (tabName === 'statements') await renderStatementsView();
  if (tabName === 'f07') await renderF07View();
  if (tabName === 'users') renderUsersView();
}

function initSearchAndFilters() {
  const searchInput = document.getElementById('pos-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value.toLowerCase();
      renderPosCatalog();
    });
  }
}

function renderCategoryPills() {
  const categoryContainer = document.getElementById('pos-category-filters');
  if (!categoryContainer) return;

  const dynamicCategories = ['Todos', ...new Set(state.products.map((p) => p.category))];
  categoryContainer.innerHTML = dynamicCategories
    .map(
      (cat) => `
      <button
        type="button"
        class="px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
          state.selectedCategory === cat ? 'bg-brand-navy text-white shadow-sm' : 'bg-white text-slate-600 border border-slate-200 hover:border-brand-navy'
        }"
        data-category="${cat}"
      >${cat}</button>`
    )
    .join('');

  categoryContainer.onclick = (e) => {
    const btn = e.target.closest('[data-category]');
    if (!btn) return;
    state.selectedCategory = btn.getAttribute('data-category');
    renderCategoryPills();
    renderPosCatalog();
  };
}

function initCustomerAndPaymentForm() {
  const docTypeFac = document.getElementById('doctype-fac');
  const docTypeCcf = document.getElementById('doctype-ccf');
  const ccfFields = document.getElementById('ccf-fields');
  const facFields = document.getElementById('fac-fields');
  const ccfSelect = document.getElementById('cust-ccf-select');
  const paySelect = document.getElementById('pos-payment-method');
  const creditBox = document.getElementById('pos-credit-terms-box');
  const retentionSwitch = document.getElementById('retention-switch');

  const updateDocTypeUI = () => {
    if (state.docType === 'CCF') {
      docTypeCcf.classList.add('bg-brand-navy', 'text-white', 'shadow-sm');
      docTypeCcf.classList.remove('bg-white', 'text-slate-700');
      docTypeFac.classList.remove('bg-brand-navy', 'text-white', 'shadow-sm');
      docTypeFac.classList.add('bg-white', 'text-slate-700');
      ccfFields.classList.remove('hidden');
      facFields.classList.add('hidden');
    } else {
      docTypeFac.classList.add('bg-brand-navy', 'text-white', 'shadow-sm');
      docTypeFac.classList.remove('bg-white', 'text-slate-700');
      docTypeCcf.classList.remove('bg-brand-navy', 'text-white', 'shadow-sm');
      docTypeCcf.classList.add('bg-white', 'text-slate-700');
      facFields.classList.remove('hidden');
      ccfFields.classList.add('hidden');
    }
    renderCartTotals();
  };

  docTypeFac?.addEventListener('click', () => {
    state.docType = 'FAC';
    updateDocTypeUI();
  });

  docTypeCcf?.addEventListener('click', () => {
    state.docType = 'CCF';
    updateDocTypeUI();
  });

  ccfSelect?.addEventListener('change', (e) => {
    const cli = state.customers.find((c) => String(c.id_cliente) === e.target.value);
    if (cli) {
      state.customer.businessName = cli.nombre || '';
      state.customer.nrc = cli.nrc || '';
      state.customer.nit = cli.nit || '';
      state.customer.giro = cli.giro || '';
      state.customer.address = cli.direccion || '';
      state.applyRetention = Boolean(cli.gran_contribuyente);

      document.getElementById('cust-ccf-name').value = state.customer.businessName;
      document.getElementById('cust-ccf-nrc').value = state.customer.nrc;
      document.getElementById('cust-ccf-nit').value = state.customer.nit;
      document.getElementById('cust-ccf-giro').value = state.customer.giro;
      document.getElementById('cust-ccf-address').value = state.customer.address;
      if (retentionSwitch) retentionSwitch.checked = state.applyRetention;
      renderCartTotals();
    }
  });

  paySelect?.addEventListener('change', (e) => {
    state.paymentMethod = e.target.value;
    creditBox?.classList.toggle('hidden', state.paymentMethod !== 'credit');
  });

  document.getElementById('pos-credit-terms')?.addEventListener('input', (e) => {
    state.creditTerms = e.target.value;
  });

  retentionSwitch?.addEventListener('change', (e) => {
    state.applyRetention = e.target.checked;
    renderCartTotals();
  });

  const bindInput = (id, prop) => {
    document.getElementById(id)?.addEventListener('input', (e) => {
      state.customer[prop] = e.target.value;
    });
  };

  bindInput('cust-fac-name', 'name');
  bindInput('cust-fac-doc', 'docNumber');
  bindInput('cust-ccf-name', 'businessName');
  bindInput('cust-ccf-nrc', 'nrc');
  bindInput('cust-ccf-nit', 'nit');
  bindInput('cust-ccf-giro', 'giro');
  bindInput('cust-ccf-address', 'address');

  document.getElementById('btn-clear-cart')?.addEventListener('click', () => {
    state.cart = [];
    renderCart();
    renderPosCatalog();
  });

  document.getElementById('btn-checkout')?.addEventListener('click', () => processCheckout());
}

function initExtraForms() {
  document.getElementById('form-new-product')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.createProduct({
        code: document.getElementById('prod-code').value,
        name: document.getElementById('prod-name').value,
        category: document.getElementById('prod-category').value,
        cost: Number(document.getElementById('prod-cost').value),
        price: Number(document.getElementById('prod-price').value),
        stock: 0,
      });
      e.target.reset();
      await state.loadAllFromDB();
      populateSelectorsFromDB();
      renderAll();
      showToast('Artículo guardado en el catálogo', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-new-purchase')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.createPurchase({
        id_proveedor: Number(document.getElementById('purch-supplier').value),
        numero_ccf: document.getElementById('purch-ccf').value,
        condicion_pago: document.getElementById('purch-payment').value,
        aplicar_percepcion: document.getElementById('purch-perception').checked,
        items: [
          {
            id_producto: document.getElementById('purch-product').value,
            cantidad: Number(document.getElementById('purch-qty').value),
            costo_unitario: Number(document.getElementById('purch-cost').value),
          },
        ],
      });
      e.target.reset();
      await state.loadAllFromDB();
      renderAll();
      showToast('Compra contabilizada (Inventario + IVA Crédito Fiscal)', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-manual-entry')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const monto = Number(document.getElementById('manual-amount').value);
    try {
      await api.createManualEntry({
        glosa: document.getElementById('manual-glosa').value,
        lines: [
          { cuenta: document.getElementById('manual-debit-acc').value, debe: monto, haber: 0 },
          { cuenta: document.getElementById('manual-credit-acc').value, debe: 0, haber: monto },
        ],
      });
      e.target.reset();
      await state.loadAllFromDB();
      renderAll();
      showToast('Partida manual registrada en Libro Diario', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('form-new-user')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api.createUser({
        nombre: document.getElementById('usr-name').value,
        email: document.getElementById('usr-email').value,
        password: document.getElementById('usr-password').value,
        rol: document.getElementById('usr-role').value,
      });
      e.target.reset();
      await state.loadAllFromDB();
      renderUsersView();
      showToast('Usuario creado correctamente con contraseña cifrada', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function initModalEvents() {
  document.getElementById('btn-close-modal')?.addEventListener('click', () => {
    document.getElementById('voucher-modal')?.classList.add('hidden');
  });
  document.getElementById('btn-print-voucher')?.addEventListener('click', () => window.print());
}

function renderAll() {
  renderCategoryPills();
  renderPosCatalog();
  renderCart();
  renderAccountingView();
  renderSalesView();
  renderInventoryView();
  renderCreditsView();
  renderPurchasesView();
  renderUsersView();
}

function renderPosCatalog() {
  const container = document.getElementById('pos-products-grid');
  if (!container) return;

  const filtered = state.products.filter((p) => {
    const matchesCat = state.selectedCategory === 'Todos' || p.category === state.selectedCategory;
    const matchesQuery =
      p.name.toLowerCase().includes(state.searchQuery) || p.code.toLowerCase().includes(state.searchQuery);
    return matchesCat && matchesQuery;
  });

  container.innerHTML = filtered
    .map((p) => {
      const inCart = state.cart.find((item) => item.id === p.id);
      const availableStock = p.stock - (inCart ? inCart.quantity : 0);
      const isOutOfStock = availableStock <= 0;
      const priceWithIva = Number(p.price) * (1 + TAX_CONFIG.IVA_RATE);

      return `
      <div class="bg-white rounded-xl border border-slate-200 hover:border-brand-navy p-4 flex flex-col justify-between ${isOutOfStock ? 'opacity-60' : ''}">
        <div>
          <div class="flex justify-between items-center mb-2">
            <span class="text-[10px] font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">${p.code}</span>
            <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${isOutOfStock ? 'bg-rose-500 text-white' : 'bg-emerald-600 text-white'}">
              ${isOutOfStock ? 'Agotado' : `Stock: ${availableStock}`}
            </span>
          </div>
          <span class="text-[10px] uppercase font-semibold text-brand-gold">${p.category}</span>
          <h3 class="text-sm font-semibold text-slate-800 mt-0.5">${p.name}</h3>
          <p class="text-xs text-slate-500 mt-1 line-clamp-2">${p.description || ''}</p>
        </div>

        <div class="mt-3 pt-3 border-t border-slate-100">
          <div class="flex justify-between mb-2">
            <div><span class="text-[10px] text-slate-400 block">Base Neta</span><span class="text-xs font-bold font-mono">${formatCurrency(p.price)}</span></div>
            <div class="text-right"><span class="text-[10px] text-brand-navy font-semibold block">Con IVA</span><span class="text-sm font-extrabold font-mono text-brand-navy">${formatCurrency(priceWithIva)}</span></div>
          </div>
          <button
            type="button"
            class="w-full py-2 px-3 rounded-lg text-xs font-semibold ${isOutOfStock ? 'bg-slate-200 text-slate-400' : 'bg-brand-navy hover:bg-brand-dark text-white'}"
            onclick="window.addToCart('${p.id}')"
            ${isOutOfStock ? 'disabled' : ''}
          >+ Agregar al Ticket</button>
        </div>
      </div>`;
    })
    .join('');
}

window.addToCart = (productId) => {
  const product = state.products.find((p) => p.id === productId);
  if (!product) return;
  const existing = state.cart.find((i) => i.id === productId);
  if (existing) {
    if (existing.quantity >= product.stock) return showToast('Stock máximo alcanzado', 'warning');
    existing.quantity++;
  } else {
    state.cart.push({ ...product, quantity: 1 });
  }
  renderCart();
  renderPosCatalog();
};

window.updateCartQty = (productId, delta) => {
  const item = state.cart.find((i) => i.id === productId);
  const product = state.products.find((p) => p.id === productId);
  if (!item || !product) return;
  const newQty = item.quantity + delta;
  if (newQty <= 0) {
    state.cart = state.cart.filter((i) => i.id !== productId);
  } else if (newQty <= product.stock) {
    item.quantity = newQty;
  }
  renderCart();
  renderPosCatalog();
};

function renderCart() {
  const container = document.getElementById('pos-cart-items');
  const countBadge = document.getElementById('cart-items-count');
  if (countBadge) countBadge.textContent = state.cart.reduce((s, i) => s + i.quantity, 0);

  if (!container) return;
  if (state.cart.length === 0) {
    container.innerHTML = `<p class="text-xs text-slate-400 text-center py-8">Selecciona productos del catálogo para facturar.</p>`;
    renderCartTotals();
    return;
  }

  container.innerHTML = state.cart
    .map(
      (item) => `
      <div class="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
        <div class="min-w-0 pr-2">
          <p class="font-semibold truncate">${item.name}</p>
          <span class="text-[11px] font-mono text-slate-500">${formatCurrency(item.price)} x ${item.quantity}</span>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" onclick="window.updateCartQty('${item.id}', -1)" class="px-2 py-0.5 bg-white border rounded font-bold">-</button>
          <span class="font-mono font-bold">${item.quantity}</span>
          <button type="button" onclick="window.updateCartQty('${item.id}', 1)" class="px-2 py-0.5 bg-white border rounded font-bold">+</button>
        </div>
      </div>`
    )
    .join('');

  renderCartTotals();
}

function renderCartTotals() {
  const totals = calculateInvoiceTotals(state.cart, state.applyRetention);
  document.getElementById('calc-subtotal').textContent = formatCurrency(totals.baseGravada);
  document.getElementById('calc-iva').textContent = formatCurrency(totals.ivaDebito);
  const retRow = document.getElementById('calc-retention-row');
  if (state.applyRetention && totals.baseGravada >= TAX_CONFIG.MIN_RETENTION_BASE) {
    retRow.classList.remove('hidden');
    document.getElementById('calc-retention').textContent = `- ${formatCurrency(totals.retencion1)}`;
  } else {
    retRow.classList.add('hidden');
  }
  document.getElementById('calc-total').textContent = formatCurrency(totals.totalPagar);
  document.getElementById('btn-checkout').disabled = state.cart.length === 0;
}

async function processCheckout() {
  const btn = document.getElementById('btn-checkout');
  btn.disabled = true;
  try {
    const result = await api.createSale({
      docType: state.docType,
      customer: { ...state.customer },
      items: state.cart.map((i) => ({ id: i.id, quantity: i.quantity })),
      applyRetention: state.applyRetention,
      paymentMethod: state.paymentMethod,
      creditTerms: state.creditTerms,
    });

    state.cart = [];
    await state.loadAllFromDB();
    populateSelectorsFromDB();
    renderAll();
    showToast(`Comprobante ${result.sale.voucherNumber} emitido y contabilizado`, 'success');
    openVoucherModal(result.sale);
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    btn.disabled = state.cart.length === 0;
  }
}

function renderAccountingView() {
  const container = document.getElementById('journal-entries-container');
  if (!container) return;
  const summary = calculateLedgerTotals(state.journalEntries);
  document.getElementById('ledger-entry-count').textContent = summary.entryCount;
  document.getElementById('ledger-total-debit').textContent = formatCurrency(summary.accumulatedDebit);
  document.getElementById('ledger-total-credit').textContent = formatCurrency(summary.accumulatedCredit);

  container.innerHTML = state.journalEntries
    .map(
      (entry) => `
      <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
        <div class="bg-slate-50 border-b px-4 py-2.5 flex justify-between items-center text-xs">
          <div>
            <span class="px-2 py-0.5 rounded bg-brand-navy text-brand-pearl font-mono font-bold">PARTIDA N° ${String(entry.entryNumber).padStart(4, '0')}</span>
            <span class="ml-2 font-semibold text-slate-600">Ref: ${entry.voucherNumber || 'N/A'}</span>
          </div>
          <span class="text-emerald-700 font-bold">✔ Cuadrada</span>
        </div>
        <table class="w-full text-xs">
          <thead class="bg-slate-100/70 text-[10px] uppercase text-slate-500 border-b">
            <tr><th class="py-2 px-4 text-left">Código</th><th class="py-2 px-4 text-left">Cuenta Contable</th><th class="py-2 px-4 text-right">Debe</th><th class="py-2 px-4 text-right">Haber</th></tr>
          </thead>
          <tbody class="divide-y font-mono">
            ${entry.rows
              .map(
                (r) => `
              <tr>
                <td class="py-2 px-4 font-bold">${r.code}</td>
                <td class="py-2 px-4 font-sans ${r.credit > 0 ? 'pl-8 text-slate-600' : 'font-semibold'}">${r.subName}</td>
                <td class="py-2 px-4 text-right">${r.debit > 0 ? formatCurrency(r.debit) : '—'}</td>
                <td class="py-2 px-4 text-right">${r.credit > 0 ? formatCurrency(r.credit) : '—'}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
        <div class="px-4 py-2 bg-slate-50 border-t text-xs text-slate-600 italic">${entry.glosa}</div>
      </div>`
    )
    .join('');
}

function renderSalesView() {
  const tbody = document.getElementById('sales-history-tbody');
  if (!tbody) return;
  document.getElementById('sales-stat-count').textContent = state.sales.length;
  document.getElementById('sales-stat-base').textContent = formatCurrency(state.sales.reduce((s, v) => s + v.totals.baseGravada, 0));
  document.getElementById('sales-stat-iva').textContent = formatCurrency(state.sales.reduce((s, v) => s + v.totals.ivaDebito, 0));
  document.getElementById('sales-stat-total').textContent = formatCurrency(state.sales.reduce((s, v) => s + v.totals.totalPagar, 0));

  tbody.innerHTML = state.sales
    .map(
      (s) => `
      <tr>
        <td class="py-2.5 px-4 font-mono font-bold text-brand-navy">${s.voucherNumber}</td>
        <td class="py-2.5 px-4 text-slate-500">${new Date(s.timestamp).toLocaleDateString('es-SV')}</td>
        <td class="py-2.5 px-4 font-semibold">${s.docType} (${s.paymentMethod})</td>
        <td class="py-2.5 px-4">${s.customer.businessName || s.customer.name}</td>
        <td class="py-2.5 px-4 text-right font-mono">${formatCurrency(s.totals.baseGravada)}</td>
        <td class="py-2.5 px-4 text-right font-mono">${formatCurrency(s.totals.ivaDebito)}</td>
        <td class="py-2.5 px-4 text-right font-mono">${formatCurrency(s.totals.retencion1)}</td>
        <td class="py-2.5 px-4 text-right font-mono font-bold">${formatCurrency(s.totals.totalPagar)}</td>
        <td class="py-2.5 px-4 text-center"><button onclick="window.viewSaleVoucher('${s.id}')" class="px-2 py-1 bg-slate-100 rounded font-semibold">Ver</button></td>
      </tr>`
    )
    .join('');
}

window.viewSaleVoucher = async (id) => {
  const fullSale = await api.getSaleById(id);
  openVoucherModal(fullSale);
};

function renderInventoryView() {
  const tbody = document.getElementById('inventory-tbody');
  if (!tbody) return;
  document.getElementById('inv-stat-items').textContent = state.products.reduce((s, p) => s + p.stock, 0);
  document.getElementById('inv-stat-low').textContent = state.products.filter((p) => p.stock <= 2).length;

  tbody.innerHTML = state.products
    .map(
      (p) => `
      <tr>
        <td class="py-2.5 px-4 font-mono font-bold">${p.code}</td>
        <td class="py-2.5 px-4 font-semibold">${p.name}</td>
        <td class="py-2.5 px-4">${p.category}</td>
        <td class="py-2.5 px-4 text-right font-mono text-slate-500">${formatCurrency(p.cost)}</td>
        <td class="py-2.5 px-4 text-right font-mono">${formatCurrency(p.price)}</td>
        <td class="py-2.5 px-4 text-right font-mono font-bold text-brand-navy">${formatCurrency(Number(p.price) * 1.13)}</td>
        <td class="py-2.5 px-4 text-center font-mono font-bold">${p.stock}</td>
        <td class="py-2.5 px-4 text-center"><button onclick="window.quickRestock('${p.id}')" class="px-2 py-1 bg-slate-100 hover:bg-brand-navy hover:text-white rounded text-xs">+5 Stock</button></td>
      </tr>`
    )
    .join('');
}

window.quickRestock = async (id) => {
  await api.restockProduct(id, 5);
  await state.loadAllFromDB();
  renderAll();
  showToast('Stock reabastecido en inventario', 'success');
};

function renderCreditsView() {
  const tbody = document.getElementById('credits-tbody');
  if (!tbody) return;
  const pendientes = state.sales.filter((s) => Number(s.totals.saldoPendiente) > 0);
  tbody.innerHTML =
    pendientes.length === 0
      ? `<tr><td colspan="6" class="p-6 text-center text-slate-400">No hay facturas al crédito con saldo pendiente.</td></tr>`
      : pendientes
          .map(
            (s) => `
          <tr>
            <td class="py-2.5 px-4 font-mono font-bold">${s.voucherNumber}</td>
            <td class="py-2.5 px-4 font-semibold">${s.customer.businessName || s.customer.name}</td>
            <td class="py-2.5 px-4">${s.creditTerms || 'Crédito'}</td>
            <td class="py-2.5 px-4 text-right font-mono">${formatCurrency(s.totals.totalPagar)}</td>
            <td class="py-2.5 px-4 text-right font-mono font-bold text-rose-600">${formatCurrency(s.totals.saldoPendiente)}</td>
            <td class="py-2.5 px-4 text-center">
              <button onclick="window.registerAbono('${s.id}', ${s.totals.saldoPendiente})" class="px-3 py-1 bg-emerald-600 text-white rounded font-bold">Abonar</button>
            </td>
          </tr>`
          )
          .join('');
}

window.registerAbono = async (saleId, saldo) => {
  const val = prompt(`Saldo pendiente: ${formatCurrency(saldo)}\nIngrese el monto a abonar ($):`, saldo);
  if (!val) return;
  try {
    await api.payCreditSale(saleId, { amount: Number(val), metodo: 'cash' });
    await state.loadAllFromDB();
    renderAll();
    showToast('Abono registrado y contabilizado correctamente', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

function renderPurchasesView() {
  const tbody = document.getElementById('purchases-tbody');
  if (!tbody) return;
  tbody.innerHTML = state.purchases
    .map(
      (c) => `
      <tr>
        <td class="py-2.5 px-4 font-bold">${c.numero_ccf}</td>
        <td class="py-2.5 px-4 font-sans font-semibold">${c.proveedor_nombre}</td>
        <td class="py-2.5 px-4 text-right">${formatCurrency(c.base_neta)}</td>
        <td class="py-2.5 px-4 text-right text-brand-navy">${formatCurrency(c.iva_credito)}</td>
        <td class="py-2.5 px-4 text-right">${formatCurrency(c.iva_percibido)}</td>
        <td class="py-2.5 px-4 text-right font-bold">${formatCurrency(c.total_compra)}</td>
      </tr>`
    )
    .join('');
}

function renderUsersView() {
  const tbody = document.getElementById('users-tbody');
  if (!tbody) return;
  tbody.innerHTML = state.users
    .map(
      (u) => `
      <tr>
        <td class="py-2.5 px-4 font-semibold">${u.nombre}</td>
        <td class="py-2.5 px-4 font-mono text-slate-600">${u.email}</td>
        <td class="py-2.5 px-4 font-mono font-bold">${u.rol === 'ADMIN' ? 'Administrador' : 'Cajero'}</td>
        <td class="py-2.5 px-4 text-center">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${u.activo ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
            ${u.activo ? 'Activo' : 'Inactivo'}
          </span>
        </td>
        <td class="py-2.5 px-4 text-right space-x-2">
          <button onclick="window.changeUserPassword(${u.id_usuario}, '${u.nombre}')" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded font-semibold">Cambiar Clave</button>
          <button onclick="window.toggleUserStatus(${u.id_usuario}, ${u.activo ? 'false' : 'true'})" class="px-2.5 py-1 ${u.activo ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'} rounded font-semibold">
            ${u.activo ? 'Desactivar' : 'Activar'}
          </button>
        </td>
      </tr>`
    )
    .join('');
}

window.changeUserPassword = async (id, nombre) => {
  const nueva = prompt(`Nueva contraseña para ${nombre} (mínimo 4 caracteres):`);
  if (!nueva || nueva.trim().length < 4) return;
  try {
    await api.updateUser(id, { password: nueva.trim() });
    showToast('Contraseña actualizada y cifrada correctamente', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

window.toggleUserStatus = async (id, nuevoEstado) => {
  try {
    await api.updateUser(id, { activo: nuevoEstado });
    await state.loadAllFromDB();
    renderUsersView();
    showToast('Estado de usuario actualizado', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
};

async function renderTAccountsView() {
  const grid = document.getElementById('t-accounts-grid');
  if (!grid) return;
  const accounts = await api.getTAccounts();
  grid.innerHTML = accounts
    .map(
      (acc) => `
      <div class="bg-white rounded-xl border border-slate-300 p-4 shadow-2xs">
        <div class="text-center border-b-2 border-slate-900 pb-2 mb-2">
          <span class="text-[10px] font-mono bg-slate-100 px-2 py-0.5 rounded font-bold">${acc.code}</span>
          <h4 class="font-bold text-xs text-slate-900 mt-1">${acc.subName}</h4>
        </div>
        <div class="grid grid-cols-2 divide-x-2 divide-slate-900 text-xs font-mono min-h-[80px]">
          <div class="pr-2 space-y-1">
            <div class="text-[10px] text-center font-sans font-bold text-slate-400">DEBE</div>
            ${acc.debits.map((d) => `<div class="flex justify-between"><span>#${d.entryNumber}</span><span>${formatCurrency(d.amount)}</span></div>`).join('')}
          </div>
          <div class="pl-2 space-y-1">
            <div class="text-[10px] text-center font-sans font-bold text-slate-400">HABER</div>
            ${acc.credits.map((c) => `<div class="flex justify-between"><span>#${c.entryNumber}</span><span>${formatCurrency(c.amount)}</span></div>`).join('')}
          </div>
        </div>
        <div class="border-t border-slate-300 mt-3 pt-2 text-xs font-mono flex justify-between font-bold">
          <span>${acc.saldoDeudor > 0 ? 'Saldo Deudor:' : 'Saldo Acreedor:'}</span>
          <span class="text-brand-navy">${formatCurrency(acc.saldoDeudor || acc.saldoAcreedor)}</span>
        </div>
      </div>`
    )
    .join('');
}

async function renderStatementsView() {
  const container = document.getElementById('statements-container');
  if (!container) return;
  const { estadoResultados, balanceGeneral } = await api.getBalanceSheet();

  container.innerHTML = `
    <div class="bg-white rounded-xl border border-slate-200 p-5 space-y-3 text-xs font-mono">
      <h3 class="font-sans font-bold text-sm text-brand-navy border-b pb-2">Estado de Resultados Integral</h3>
      <div class="flex justify-between"><span>(+) Ingresos por Ventas Netas</span><strong>${formatCurrency(estadoResultados.ingresos)}</strong></div>
      <div class="flex justify-between text-rose-700"><span>(-) Costos y Gastos de Operación</span><span>-${formatCurrency(estadoResultados.costosGastos)}</span></div>
      <div class="flex justify-between border-t-2 border-slate-900 pt-2 text-sm font-black text-emerald-700">
        <span>(=) UTILIDAD DEL EJERCICIO</span><span>${formatCurrency(estadoResultados.utilidadEjercicio)}</span>
      </div>
    </div>

    <div class="bg-white rounded-xl border border-slate-200 p-5 space-y-2 text-xs font-mono">
      <div class="flex justify-between items-center border-b pb-2">
        <h3 class="font-sans font-bold text-sm text-brand-navy">Balance General (Activo = Pasivo + Patrimonio)</h3>
        <span class="px-2 py-0.5 rounded text-[10px] font-sans font-bold ${balanceGeneral.ecuacionCuadrada ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">
          ${balanceGeneral.ecuacionCuadrada ? 'ECUACIÓN CUADRADA' : 'DESCUADRE'}
        </span>
      </div>
      <div class="font-sans font-bold text-slate-400 uppercase text-[10px]">Activos</div>
      ${balanceGeneral.activos.map((a) => `<div class="flex justify-between pl-2"><span>${a.codigo} ${a.nombre}</span><span>${formatCurrency(a.saldo)}</span></div>`).join('')}
      <div class="flex justify-between font-bold bg-blue-50 p-1.5 rounded"><span>TOTAL ACTIVOS</span><span>${formatCurrency(balanceGeneral.totalActivos)}</span></div>

      <div class="font-sans font-bold text-slate-400 uppercase text-[10px] pt-2">Pasivos y Patrimonio</div>
      ${balanceGeneral.pasivos.map((p) => `<div class="flex justify-between pl-2"><span>${p.codigo} ${p.nombre}</span><span>${formatCurrency(p.saldo)}</span></div>`).join('')}
      ${balanceGeneral.patrimonio.map((pt) => `<div class="flex justify-between pl-2"><span>${pt.codigo} ${pt.nombre}</span><span>${formatCurrency(pt.saldo)}</span></div>`).join('')}
      <div class="flex justify-between pl-2 text-emerald-700"><span>3104 Utilidad del Ejercicio</span><span>${formatCurrency(balanceGeneral.utilidadEjercicio)}</span></div>
      <div class="flex justify-between font-bold bg-amber-50 p-1.5 rounded"><span>TOTAL PASIVO + PATRIMONIO</span><span>${formatCurrency(balanceGeneral.totalPasivoMasPatrimonio)}</span></div>
    </div>`;
}

async function renderF07View() {
  const container = document.getElementById('f07-container');
  if (!container) return;
  const f07 = await api.getF07Summary();
  container.innerHTML = `
    <h3 class="font-bold text-base text-brand-navy border-b pb-3 mb-4">Simulador Declaración Mensual de IVA — Formulario F-07 (El Salvador)</h3>
    <div class="space-y-2.5 text-xs font-mono">
      <div class="flex justify-between"><span>Ventas Consumidor Final (Netas):</span><strong>${formatCurrency(f07.ventasConsumidorFinal)}</strong></div>
      <div class="flex justify-between"><span>Ventas a Contribuyentes CCF (Netas):</span><strong>${formatCurrency(f07.ventasContribuyentes)}</strong></div>
      <div class="flex justify-between bg-amber-50 p-2 rounded font-bold"><span>(+) Total Débito Fiscal IVA 13% (210801):</span><span>${formatCurrency(f07.totalDebitoFiscal)}</span></div>
      <div class="flex justify-between text-sky-700"><span>(-) Crédito Fiscal por Compras 13% (110801):</span><span>-${formatCurrency(f07.creditoFiscalCompras)}</span></div>
      <div class="flex justify-between text-sky-700"><span>(-) IVA Percibido 1% (110901):</span><span>-${formatCurrency(f07.percepcionIva)}</span></div>
      <div class="flex justify-between text-sky-700"><span>(-) Retenciones IVA 1% Gran Contribuyente (110902):</span><span>-${formatCurrency(f07.totalRetenciones1)}</span></div>
      <div class="flex justify-between border-t-2 border-slate-900 pt-3 text-base font-black text-brand-navy">
        <span>(=) IMPUESTO NETO A PAGAR A HACIENDA:</span><span>${formatCurrency(f07.impuestoNetoAPagar)}</span>
      </div>
    </div>`;
}

function openVoucherModal(sale) {
  const modal = document.getElementById('voucher-modal');
  const content = document.getElementById('voucher-printable-content');
  if (!modal || !content) return;
  const isCCF = sale.docType === 'CCF';
  const company = state.company || TAX_CONFIG.COMPANY;

  content.innerHTML = `
    <div class="border-b-2 border-brand-navy pb-4 mb-4 flex justify-between items-start">
      <div>
        <h2 class="text-base font-extrabold text-brand-navy uppercase">${company.nombre_legal || company.name}</h2>
        <p class="text-xs text-slate-600">${company.giro}</p>
        <p class="text-xs font-mono font-bold mt-1">NIT: ${company.nit} · NRC: ${company.nrc}</p>
      </div>
      <div class="border-2 border-brand-navy rounded-lg p-3 text-center">
        <h3 class="text-xs font-extrabold text-brand-navy">${isCCF ? 'COMPROBANTE DE CRÉDITO FISCAL' : 'FACTURA CONSUMIDOR FINAL'}</h3>
        <p class="text-sm font-mono font-extrabold mt-1">${sale.voucherNumber}</p>
      </div>
    </div>
    <div class="bg-slate-50 border rounded-lg p-3 mb-4 text-xs grid grid-cols-2 gap-2">
      <div><strong>Receptor:</strong> ${isCCF ? sale.customer.businessName : sale.customer.name}</div>
      <div><strong>${isCCF ? 'NRC:' : 'DUI:'}</strong> ${isCCF ? sale.customer.nrc : sale.customer.docNumber || 'N/A'}</div>
      ${isCCF ? `<div><strong>NIT:</strong> ${sale.customer.nit}</div><div><strong>Giro:</strong> ${sale.customer.giro}</div>` : ''}
    </div>
    <table class="w-full text-xs border mb-4">
      <thead class="bg-brand-navy text-white"><tr><th class="p-2">Cant</th><th class="p-2 text-left">Descripción</th><th class="p-2 text-right">Base Gravada</th></tr></thead>
      <tbody class="divide-y font-mono">
        ${(sale.items || []).map((i) => `<tr><td class="p-2 text-center">${i.quantity}</td><td class="p-2 font-sans">${i.name}</td><td class="p-2 text-right">${formatCurrency(i.lineBase)}</td></tr>`).join('')}
      </tbody>
    </table>
    <div class="text-xs font-mono space-y-1 text-right">
      <div>Ventas Gravadas: <strong>${formatCurrency(sale.totals.baseGravada)}</strong></div>
      <div>IVA 13%: <strong>${formatCurrency(sale.totals.ivaDebito)}</strong></div>
      ${sale.totals.retencion1 > 0 ? `<div>(-) Retención 1%: <strong>-${formatCurrency(sale.totals.retencion1)}</strong></div>` : ''}
      <div class="text-base font-extrabold text-brand-navy pt-1">TOTAL A PAGAR: ${formatCurrency(sale.totals.totalPagar)}</div>
      <div class="text-[11px] font-sans italic text-slate-500 pt-1">Son: ${numberToWords(sale.totals.totalPagar)}</div>
    </div>`;

  modal.classList.remove('hidden');
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast-notification');
  const toastMsg = document.getElementById('toast-message');
  if (!toast || !toastMsg) return;
  toastMsg.textContent = message;
  let bg = 'bg-slate-900 border-slate-700 text-white';
  if (type === 'success') bg = 'bg-emerald-900 border-emerald-700 text-emerald-100';
  if (type === 'warning') bg = 'bg-amber-900 border-amber-700 text-amber-100';
  if (type === 'error') bg = 'bg-rose-900 border-rose-700 text-rose-100';
  toast.className = `fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl transition-all duration-300 ${bg}`;
  toast.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');
  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => toast.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none'), 3500);
}