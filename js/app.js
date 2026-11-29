/**
 * Aplicación Principal SPA — POS, Facturación y Contabilidad
 * Comercial Perla de Oriente S.A. de C.V.
 */

import { INITIAL_PRODUCTS, CATEGORIES } from './catalog.js?v=fotos';
import {
  TAX_CONFIG,
  calculateInvoiceTotals,
  formatCurrency,
  generateVoucherNumber,
  generateDTEUUID,
  validateCustomerData,
  numberToWords,
  roundCurrency
} from './billing.js';
import {
  createJournalEntry,
  calculateLedgerTotals,
  generateLibroMayor,
  generateTrialBalance,
  generateIncomeStatement,
  generateBalanceSheet,
  generateF07Summary
} from './accounting.js';
import { api } from './api.js?v=fotos';

// Claves de almacenamiento local
const STORAGE_KEYS = {
  PRODUCTS: 'perla_oriente_products_v1',
  SALES: 'perla_oriente_sales_v1',
  JOURNAL: 'perla_oriente_journal_v1',
  SEQUENCE_FAC: 'perla_oriente_seq_fac_v1',
  SEQUENCE_CCF: 'perla_oriente_seq_ccf_v1',
  SEQUENCE_YEAR: 'perla_oriente_seq_year_v1',
  PURCHASES: 'perla_oriente_purchases_v1',
  EXPENSES: 'perla_oriente_expenses_v1'
};

// Estado Global de la SPA
class AppState {
  constructor() {
    this.activeTab = 'pos';
    this.activeReport = 'trialBalance';
    this.activeFiscal = 'purchases';
    this.selectedCategory = 'Todos';
    this.searchQuery = '';
    this.docType = 'FAC'; // 'FAC' o 'CCF'
    this.applyRetention = false;
    this.paymentMethod = 'cash'; // 'cash' | 'card' | 'credit'

    this.customer = {
      name: '',
      docNumber: '',
      businessName: '',
      nrc: '',
      nit: '',
      giro: '',
      address: ''
    };

    this.cart = [];
    this.products = this.loadProducts();
    this.sales = this.loadSales();
    this.journalEntries = this.loadJournal();
    this.purchases = this.loadPurchases();
    this.expenses = this.loadExpenses();
    const currentYear = new Date().getFullYear();
    const storedYear = Number(localStorage.getItem(STORAGE_KEYS.SEQUENCE_YEAR));
    if (storedYear !== currentYear) {
      this.seqFac = 1;
      this.seqCcf = 1;
      localStorage.setItem(STORAGE_KEYS.SEQUENCE_FAC, 1);
      localStorage.setItem(STORAGE_KEYS.SEQUENCE_CCF, 1);
      localStorage.setItem(STORAGE_KEYS.SEQUENCE_YEAR, currentYear);
    } else {
      this.seqFac = Number(localStorage.getItem(STORAGE_KEYS.SEQUENCE_FAC)) || 1;
      this.seqCcf = Number(localStorage.getItem(STORAGE_KEYS.SEQUENCE_CCF)) || 1;
    }

    this.activeModalVoucher = null;
    this.pendingRestockId = null;
  }

  loadProducts() {
    let products;
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PRODUCTS);
      products = data ? JSON.parse(data) : [...INITIAL_PRODUCTS];
    } catch {
      products = [...INITIAL_PRODUCTS];
    }
    return products.map(product => {
      const seed = INITIAL_PRODUCTS.find(item => item.code === product.code || item.id === product.id);
      return seed?.image ? { ...product, image: seed.image } : product;
    });
  }

  saveProducts() {
    localStorage.setItem(STORAGE_KEYS.PRODUCTS, JSON.stringify(this.products));
  }

  loadSales() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.SALES);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  saveSales() {
    localStorage.setItem(STORAGE_KEYS.SALES, JSON.stringify(this.sales));
  }

  loadJournal() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.JOURNAL);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  saveJournal() {
    localStorage.setItem(STORAGE_KEYS.JOURNAL, JSON.stringify(this.journalEntries));
  }

  loadPurchases() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.PURCHASES);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  savePurchases() {
    localStorage.setItem(STORAGE_KEYS.PURCHASES, JSON.stringify(this.purchases));
  }

  loadExpenses() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.EXPENSES);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  saveExpenses() {
    localStorage.setItem(STORAGE_KEYS.EXPENSES, JSON.stringify(this.expenses));
  }

  saveSequences() {
    localStorage.setItem(STORAGE_KEYS.SEQUENCE_FAC, this.seqFac);
    localStorage.setItem(STORAGE_KEYS.SEQUENCE_CCF, this.seqCcf);
    localStorage.setItem(STORAGE_KEYS.SEQUENCE_YEAR, new Date().getFullYear());
  }
}

const state = new AppState();

function setApiStatus(online) {
  const el = document.getElementById('api-status');
  if (!el) return;
  const dot = el.querySelector('span');
  const label = el.lastElementChild;
  if (dot) dot.className = `w-1.5 h-1.5 rounded-full ${online ? 'bg-moss' : 'bg-slate-400'}`;
  if (label) label.textContent = online ? 'API en línea' : 'API local';
}

// Trae catálogo, ventas y asientos desde SQL Server. Si falla, sigue con localStorage.
async function syncFromApi({ silent = false } = {}) {
  if (!api.enabled) {
    setApiStatus(false);
    return false;
  }

  try {
    const [products, sales, journalEntries] = await Promise.all([
      api.getProducts(),
      api.getSales(),
      api.getJournal()
    ]);

    state.products = products;
    state.sales = sales;
    state.journalEntries = journalEntries;
    state.saveProducts();
    state.saveSales();
    state.saveJournal();

    api.online = true;
    setApiStatus(true);
    renderAll();
    return true;
  } catch (error) {
    api.online = false;
    setApiStatus(false);
    if (!silent) showToast('API no disponible; se usa el modo local.', 'warning');
    return false;
  }
}

// --- INICIALIZACIÓN Y EVENT LISTENERS ---
document.addEventListener('DOMContentLoaded', async () => {
  initLiveClock();
  initNavigation();
  initReportTabs();
  initFiscalTabs();
  initManualEntryForms();
  initReportGenerator();
  initRestockModal();
  initSearchAndFilters();
  initCustomerForm();
  initModalEvents();

  const connected = await syncFromApi({ silent: true });
  renderAll();
  if (!connected && api.enabled) {
    showToast('API no disponible: el POS sigue en modo demostración local.', 'warning');
  }
});

function initLiveClock() {
  const clockEl = document.getElementById('live-clock');
  function update() {
    if (clockEl) {
      const now = new Date();
      clockEl.textContent = now.toLocaleTimeString('es-SV', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
    }
  }
  update();
  setInterval(update, 1000);
}

function initNavigation() {
  const navButtons = document.querySelectorAll('[data-nav-tab]');
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const targetTab = btn.getAttribute('data-nav-tab');
      switchTab(targetTab);
    });
  });

}

function initReportTabs() {
  const tabButtons = document.querySelectorAll('[data-report-tab]');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeReport = btn.getAttribute('data-report-tab');

      tabButtons.forEach(other => {
        const isCurrent = other === btn;
        other.className = isCurrent
          ? 'px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-brand-navy text-white border border-brand-navy'
          : 'px-3 py-1.5 rounded-lg text-[11px] font-semibold text-ink/60 hover:bg-brand-pearl border border-line';
      });

      document.querySelectorAll('[data-report-panel]').forEach(panel => {
        const isCurrent = panel.getAttribute('data-report-panel') === state.activeReport;
        panel.classList.toggle('hidden', !isCurrent);
      });
    });
  });
}

function initFiscalTabs() {
  const tabButtons = document.querySelectorAll('[data-fiscal-tab]');
  tabButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeFiscal = btn.getAttribute('data-fiscal-tab');

      tabButtons.forEach(other => {
        const isCurrent = other === btn;
        other.className = isCurrent
          ? 'px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-brand-navy text-white border border-brand-navy'
          : 'px-3 py-1.5 rounded-lg text-[11px] font-semibold text-ink/60 hover:bg-brand-pearl border border-line';
      });

      document.querySelectorAll('[data-fiscal-panel]').forEach(panel => {
        const isCurrent = panel.getAttribute('data-fiscal-panel') === state.activeFiscal;
        panel.classList.toggle('hidden', !isCurrent);
      });
    });
  });
}

function setupAmountAutoCalc(baseId, ivaId, totalId) {
  const baseEl = document.getElementById(baseId);
  const ivaEl = document.getElementById(ivaId);
  const totalEl = document.getElementById(totalId);
  if (!baseEl || !ivaEl || !totalEl) return;

  baseEl.addEventListener('input', () => {
    const base = Number(baseEl.value) || 0;
    const iva = roundCurrency(base * TAX_CONFIG.IVA_RATE);
    ivaEl.value = iva.toFixed(2);
    totalEl.value = roundCurrency(base + iva).toFixed(2);
  });

  ivaEl.addEventListener('input', () => {
    const base = Number(baseEl.value) || 0;
    const iva = Number(ivaEl.value) || 0;
    totalEl.value = roundCurrency(base + iva).toFixed(2);
  });
}

function initManualEntryForms() {
  setupAmountAutoCalc('purchase-base', 'purchase-iva', 'purchase-total');
  setupAmountAutoCalc('expense-base', 'expense-iva', 'expense-total');

  const addPurchaseBtn = document.getElementById('btn-add-purchase');
  if (addPurchaseBtn) {
    addPurchaseBtn.addEventListener('click', () => {
      const get = id => document.getElementById(id);
      const supplier = get('purchase-supplier')?.value.trim() || '';
      const base = Number(get('purchase-base')?.value) || 0;
      const iva = Number(get('purchase-iva')?.value) || 0;

      if (!supplier) {
        showToast('Ingresa el nombre del proveedor.', 'warning');
        return;
      }
      if (base <= 0) {
        showToast('La base gravada debe ser mayor a 0.', 'warning');
        return;
      }

      state.purchases.unshift({
        id: `compra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: get('purchase-date')?.value || new Date().toISOString().slice(0, 10),
        supplier,
        docType: get('purchase-doctype')?.value || 'FAC',
        docNumber: get('purchase-docnumber')?.value.trim() || '—',
        registration: get('purchase-registration')?.value.trim() || '',
        baseGravada: roundCurrency(base),
        ivaCredito: roundCurrency(iva),
        total: roundCurrency(base + iva)
      });
      state.savePurchases();
      get('purchase-supplier').value = '';
      get('purchase-docnumber').value = '';
      get('purchase-registration').value = '';
      get('purchase-base').value = '';
      get('purchase-iva').value = '';
      get('purchase-total').value = '';
      renderFiscalView();
      renderReportsView();
      showToast('Compra registrada en el libro de compras.', 'success');
    });
  }

  const addExpenseBtn = document.getElementById('btn-add-expense');
  if (addExpenseBtn) {
    addExpenseBtn.addEventListener('click', () => {
      const get = id => document.getElementById(id);
      const description = get('expense-description')?.value.trim() || '';
      const base = Number(get('expense-base')?.value) || 0;
      const iva = Number(get('expense-iva')?.value) || 0;

      if (!description) {
        showToast('Describe el gasto.', 'warning');
        return;
      }
      if (base <= 0) {
        showToast('La base gravada debe ser mayor a 0.', 'warning');
        return;
      }

      state.expenses.unshift({
        id: `gasto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: get('expense-date')?.value || new Date().toISOString().slice(0, 10),
        category: get('expense-category')?.value || 'Administración',
        description,
        provider: get('expense-provider')?.value.trim() || '',
        baseGravada: roundCurrency(base),
        ivaCredito: roundCurrency(iva),
        total: roundCurrency(base + iva)
      });
      state.saveExpenses();
      get('expense-description').value = '';
      get('expense-provider').value = '';
      get('expense-base').value = '';
      get('expense-iva').value = '';
      get('expense-total').value = '';
      renderFiscalView();
      renderReportsView();
      showToast('Gasto registrado en la planilla.', 'success');
    });
  }
}

function initReportGenerator() {
  const btn = document.getElementById('btn-generate-report');
  if (!btn) return;

  btn.addEventListener('click', () => {
    const activePanel = document.querySelector(`[data-report-panel="${state.activeReport}"]`);
    if (!activePanel) return;

    document.body.classList.add('printing-report');
    const cleanup = () => {
      document.body.classList.remove('printing-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  });
}

function initRestockModal() {
  const modal = document.getElementById('restock-modal');
  const input = document.getElementById('restock-quantity');
  const confirmBtn = document.getElementById('btn-restock-confirm');
  const cancelBtn = document.getElementById('btn-restock-cancel');
  if (!modal || !input || !confirmBtn || !cancelBtn) return;

  const close = () => {
    modal.classList.add('hidden');
    state.pendingRestockId = null;
  };

  cancelBtn.addEventListener('click', close);
  modal.addEventListener('click', e => {
    if (e.target === modal) close();
  });

  confirmBtn.addEventListener('click', () => {
    const product = state.products.find(item => String(item.id) === String(state.pendingRestockId));
    const quantity = Number(input.value);

    if (!product) {
      close();
      return;
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      showToast('Ingresa una cantidad entera mayor a 0.', 'warning');
      return;
    }

    product.stock += quantity;
    state.saveProducts();
    close();
    renderInventoryView();
    renderPosCatalog();
    showToast(`Se agregaron ${quantity} unidades a "${product.name}". Stock actual: ${product.stock}.`, 'success');
  });
}

export function switchTab(tabName) {
  state.activeTab = tabName;

  // Actualizar botones del sidebar
  document.querySelectorAll('[data-nav-tab]').forEach(btn => {
    const isCurrent = btn.getAttribute('data-nav-tab') === tabName;
    if (isCurrent) {
      btn.className = 'app-nav-active w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-left bg-ink text-white';
    } else {
      btn.className = 'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-slate-600 hover:bg-white hover:text-ink text-left';
    }
  });

  // Mostrar la sección correspondiente
  const sections = ['pos', 'accounting', 'reports', 'fiscal', 'sales', 'inventory'];
  sections.forEach(sec => {
    const el = document.getElementById(`view-${sec}`);
    if (el) {
      if (sec === tabName) {
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
    }
  });

  // Renderizar la vista activada
  if (tabName === 'pos') renderPosCatalog();
  if (tabName === 'accounting') renderAccountingView();
  if (tabName === 'reports') renderReportsView();
  if (tabName === 'fiscal') renderFiscalView();
  if (tabName === 'sales') renderSalesView();
  if (tabName === 'inventory') renderInventoryView();
}

function initSearchAndFilters() {
  const searchInput = document.getElementById('pos-search-input');
  if (searchInput) {
    searchInput.addEventListener('input', e => {
      state.searchQuery = e.target.value.toLowerCase();
      renderPosCatalog();
    });
  }

  const categoryContainer = document.getElementById('pos-category-filters');
  if (categoryContainer) {
    categoryContainer.innerHTML = CATEGORIES.map(cat => `
      <button
        class="category-pill px-3 py-1.5 rounded-full text-xs font-medium ${
          state.selectedCategory === cat
            ? 'bg-ink text-white border border-ink'
            : 'bg-white text-slate-600 border border-line hover:text-ink'
        }"
        data-category="${cat}"
      >
        ${cat}
      </button>
    `).join('');

    categoryContainer.addEventListener('click', e => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      state.selectedCategory = btn.getAttribute('data-category');

      document.querySelectorAll('.category-pill').forEach(b => {
        const isCurrent = b.getAttribute('data-category') === state.selectedCategory;
        if (isCurrent) {
          b.className = 'category-pill px-3 py-1.5 rounded-full text-xs font-medium bg-ink text-white border border-ink';
        } else {
          b.className = 'category-pill px-3 py-1.5 rounded-full text-xs font-medium bg-white text-slate-600 border border-line hover:text-ink';
        }
      });

      renderPosCatalog();
    });
  }
}

function initCustomerForm() {
  const docTypeFac = document.getElementById('doctype-fac');
  const docTypeCcf = document.getElementById('doctype-ccf');
  const ccfFields = document.getElementById('ccf-fields');
  const facFields = document.getElementById('fac-fields');
  const retentionSwitch = document.getElementById('retention-switch');

  function updateDocTypeUI() {
    const retentionRow = document.getElementById('retention-row');
    const retentionAllowed = state.docType === 'CCF';
    if (retentionRow) retentionRow.classList.toggle('hidden', !retentionAllowed);
    if (retentionSwitch) {
      retentionSwitch.disabled = !retentionAllowed;
      if (!retentionAllowed && state.applyRetention) {
        state.applyRetention = false;
        retentionSwitch.checked = false;
      }
    }

    if (state.docType === 'CCF') {
      docTypeCcf.className = 'py-1.5 px-2 rounded-lg text-center bg-white text-ink shadow-sm border border-line';
      docTypeFac.className = 'py-1.5 px-2 rounded-lg text-center text-ink/60 hover:text-ink';

      ccfFields.classList.remove('hidden');
      facFields.classList.add('hidden');
    } else {
      docTypeFac.className = 'py-1.5 px-2 rounded-lg text-center bg-white text-ink shadow-sm border border-line';
      docTypeCcf.className = 'py-1.5 px-2 rounded-lg text-center text-ink/60 hover:text-ink';

      facFields.classList.remove('hidden');
      ccfFields.classList.add('hidden');
    }
    renderCartTotals();
  }

  if (docTypeFac && docTypeCcf) {
    docTypeFac.addEventListener('click', () => {
      state.docType = 'FAC';
      updateDocTypeUI();
    });
    docTypeCcf.addEventListener('click', () => {
      state.docType = 'CCF';
      updateDocTypeUI();
    });
  }

  if (retentionSwitch) {
    retentionSwitch.addEventListener('change', e => {
      state.applyRetention = e.target.checked;
      renderCartTotals();
    });
  }

  const paymentSelect = document.getElementById('payment-method');
  if (paymentSelect) {
    state.paymentMethod = paymentSelect.value;
    paymentSelect.addEventListener('change', e => {
      state.paymentMethod = e.target.value;
    });
  }

  // Bind inputs to customer state
  const bindInput = (id, prop) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', e => {
        state.customer[prop] = e.target.value;
      });
    }
  };

  bindInput('cust-fac-name', 'name');

  // Control estricto de DUI: solo números y límite estricto de 8 a 9 dígitos
  const facDocInput = document.getElementById('cust-fac-doc');
  if (facDocInput) {
    const sanitizeDui = () => {
      const digitsOnly = facDocInput.value.replace(/\D/g, '').slice(0, 9);
      facDocInput.value = digitsOnly;
      state.customer.docNumber = digitsOnly;
    };
    facDocInput.addEventListener('input', sanitizeDui);
    facDocInput.addEventListener('paste', () => setTimeout(sanitizeDui, 0));
  }

  bindInput('cust-ccf-name', 'businessName');
  bindInput('cust-ccf-nrc', 'nrc');
  bindInput('cust-ccf-nit', 'nit');
  bindInput('cust-ccf-giro', 'giro');
  bindInput('cust-ccf-address', 'address');

  updateDocTypeUI();

  // Botón Limpiar Carrito
  const clearCartBtn = document.getElementById('btn-clear-cart');
  if (clearCartBtn) {
    clearCartBtn.addEventListener('click', () => {
      if (state.cart.length === 0) return;
      if (confirm('¿Deseas vaciar el carrito actual?')) {
        state.cart = [];
        renderCart();
        showToast('Carrito vaciado', 'info');
      }
    });
  }

  // Botón Confirmar Venta
  const checkoutBtn = document.getElementById('btn-checkout');
  if (checkoutBtn) {
    checkoutBtn.addEventListener('click', () => processCheckout());
  }
}

function initModalEvents() {
  const closeBtn = document.getElementById('btn-close-modal');
  const printBtn = document.getElementById('btn-print-voucher');
  const modal = document.getElementById('voucher-modal');

  if (closeBtn) {
    closeBtn.addEventListener('click', closeVoucherModal);
  }

  if (printBtn) {
    printBtn.addEventListener('click', () => {
      window.print();
    });
  }

  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) {
        closeVoucherModal();
      }
    });
  }
}

// --- RENDERIZADO GENERAL ---
function renderAll() {
  renderPosCatalog();
  renderCart();
  renderAccountingView();
  renderReportsView();
  renderFiscalView();
  renderSalesView();
  renderInventoryView();
}

// --- MÓDULO 1: CATÁLOGO Y POS ---
function renderPosCatalog() {
  const container = document.getElementById('pos-products-grid');
  if (!container) return;

  const filtered = state.products.filter(p => {
    const matchesCat = state.selectedCategory === 'Todos' || p.category === state.selectedCategory;
    const matchesQuery = p.name.toLowerCase().includes(state.searchQuery) ||
                         p.code.toLowerCase().includes(state.searchQuery) ||
                         p.description.toLowerCase().includes(state.searchQuery);
    return matchesCat && matchesQuery;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="col-span-full py-12 text-center text-ink/50">
        <svg class="w-12 h-12 mx-auto mb-3 text-ink/20" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path>
        </svg>
        <p class="font-medium text-ink/70">No encontramos ese producto</p>
        <p class="text-xs text-ink/50 mt-1">Prueba con otro nombre o categoría.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(p => {
    const inCart = state.cart.find(item => item.id === p.id);
    const availableStock = p.stock - (inCart ? inCart.quantity : 0);
    const isOutOfStock = availableStock <= 0;
    const priceWithIva = p.price * (1 + TAX_CONFIG.IVA_RATE);

    // Icono SVG según categoría/tipo de artículo
    const iconSvg = getProductIcon(p.icon);
    const photo = p.image || INITIAL_PRODUCTS.find(item => item.code === p.code)?.image || '';

    return `
      <article class="app-card bg-white rounded-2xl border border-line overflow-hidden flex flex-col ${
        isOutOfStock ? 'opacity-60 pointer-events-none' : ''
      }">
        <div class="relative h-36 m-2.5 rounded-xl bg-brand-pearl overflow-hidden">
          ${photo
            ? `<img src="${photo}" alt="" class="absolute inset-0 h-full w-full object-cover">`
            : `<div class="absolute inset-0 flex items-center justify-center text-ink">${iconSvg}</div>`}
          <span class="absolute top-2 right-2 text-[10px] font-semibold px-2 py-0.5 bg-white text-ink">
            ${isOutOfStock ? 'Agotado' : `${availableStock} disp.`}
          </span>
        </div>

        <div class="px-3.5 pb-3.5 flex-1 flex flex-col">
          <p class="font-mono text-[10px] tracking-[0.08em] uppercase text-slate-500">${p.code}</p>
          <h3 class="text-[15px] font-semibold text-ink line-clamp-2 leading-snug tracking-tight mt-1" title="${p.name}">${p.name}</h3>
          <p class="text-[12px] text-slate-600 mt-1 line-clamp-2">${p.description}</p>
          <div class="mt-auto pt-3 flex items-end justify-between gap-2">
            <div>
              <p class="text-[11px] text-slate-500">Con IVA</p>
              <p class="text-[20px] font-semibold tracking-tight text-ink app-num leading-none">${formatCurrency(priceWithIva)}</p>
            </div>
            <button
              class="shrink-0 py-1.5 px-3 rounded-full text-[12px] font-medium border border-line bg-white hover:bg-paper ${
                isOutOfStock ? 'text-ink/30 cursor-not-allowed' : 'text-ink'
              }"
              onclick="window.addToCart('${p.id}')"
              ${isOutOfStock ? 'disabled' : ''}
            >
              ${isOutOfStock ? 'Sin stock' : 'Agregar'}
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

// --- CARRITO DE COMPRAS ---
const sameId = (a, b) => String(a) === String(b);

window.addToCart = function(productId) {
  const product = state.products.find(p => sameId(p.id, productId));
  if (!product) return;

  const existing = state.cart.find(item => sameId(item.id, productId));
  if (existing) {
    if (existing.quantity >= product.stock) {
      showToast(`No puedes agregar más de ${product.stock} unidades de este producto.`, 'warning');
      return;
    }
    existing.quantity++;
  } else {
    if (product.stock <= 0) {
      showToast('Producto agotado.', 'error');
      return;
    }
    state.cart.push({
      ...product,
      quantity: 1
    });
  }

  renderCart();
  renderPosCatalog();
  showToast(`"${product.name}" agregado al ticket.`, 'info');
};

window.updateCartQty = function(productId, delta) {
  const item = state.cart.find(i => sameId(i.id, productId));
  const product = state.products.find(p => sameId(p.id, productId));
  if (!item || !product) return;

  const newQty = item.quantity + delta;
  if (newQty <= 0) {
    window.removeFromCart(productId);
    return;
  }
  if (newQty > product.stock) {
    showToast(`Stock máximo disponible: ${product.stock} unidades`, 'warning');
    return;
  }

  item.quantity = newQty;
  renderCart();
  renderPosCatalog();
};

window.removeFromCart = function(productId) {
  state.cart = state.cart.filter(i => !sameId(i.id, productId));
  renderCart();
  renderPosCatalog();
};

function renderCart() {
  const container = document.getElementById('pos-cart-items');
  const countBadge = document.getElementById('cart-items-count');
  if (!container) return;

  const totalItems = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  if (countBadge) countBadge.textContent = totalItems;

  if (state.cart.length === 0) {
    container.innerHTML = `
      <div class="py-8 text-center px-4">
        <p class="text-[15px] font-semibold tracking-tight text-ink">Todavía no hay productos</p>
        <p class="text-[12px] text-slate-500 mt-1">Agrega algo del catálogo para ver el total.</p>
      </div>
    `;
    renderCartTotals();
    return;
  }

  container.innerHTML = state.cart.map(item => {
    const lineTotalNet = item.price * item.quantity;
    const lineTotalWithIva = lineTotalNet * (1 + TAX_CONFIG.IVA_RATE);

    return `
      <div class="flex items-center justify-between p-2.5 rounded-xl bg-brand-pearlLight border border-line">
        <div class="flex-1 pr-2 min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[11px] font-mono text-ink/50 font-semibold">${item.code}</span>
            <span class="text-[11px] text-clay font-medium truncate">${item.category}</span>
          </div>
          <p class="text-xs font-semibold text-ink truncate" title="${item.name}">${item.name}</p>
          <div class="text-[11px] text-ink/60 font-mono mt-0.5">
            ${formatCurrency(item.price)} c/u · <span class="font-semibold text-ink">${formatCurrency(lineTotalWithIva)} c/IVA</span>
          </div>
        </div>

        <div class="flex items-center gap-1 bg-white border border-line rounded-lg px-1 py-0.5">
          <button
            class="w-7 h-7 flex items-center justify-center text-ink/60 hover:text-clay hover:bg-brand-pearl rounded-lg text-sm font-semibold"
            onclick="window.updateCartQty('${item.id}', -1)"
            title="Reducir"
          >
            −
          </button>
          <span class="w-6 text-center text-xs font-bold font-mono text-ink">${item.quantity}</span>
          <button
            class="w-7 h-7 flex items-center justify-center text-ink/60 hover:text-moss hover:bg-moss/10 rounded-lg text-sm font-semibold"
            onclick="window.updateCartQty('${item.id}', 1)"
            title="Aumentar"
          >
            +
          </button>
        </div>

        <button
          class="ml-2 text-ink/40 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50"
          onclick="window.removeFromCart('${item.id}')"
          title="Eliminar producto"
        >
          <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
          </svg>
        </button>
      </div>
    `;
  }).join('');

  renderCartTotals();
}

function renderCartTotals() {
  const retentionActive = state.docType === 'CCF' && state.applyRetention;
  const totals = calculateInvoiceTotals(state.cart, retentionActive);

  const subtotalEl = document.getElementById('calc-subtotal');
  const ivaEl = document.getElementById('calc-iva');
  const retRowEl = document.getElementById('calc-retention-row');
  const retAmountEl = document.getElementById('calc-retention');
  const totalEl = document.getElementById('calc-total');
  const checkoutBtn = document.getElementById('btn-checkout');

  if (subtotalEl) subtotalEl.textContent = formatCurrency(totals.baseGravada);
  if (ivaEl) ivaEl.textContent = formatCurrency(totals.ivaDebito);

  if (retRowEl && retAmountEl) {
    if (retentionActive && totals.baseGravada >= TAX_CONFIG.MIN_RETENTION_BASE) {
      retRowEl.classList.remove('hidden');
      retAmountEl.textContent = `- ${formatCurrency(totals.retencion1)}`;
    } else {
      retRowEl.classList.add('hidden');
    }
  }

  if (totalEl) totalEl.textContent = formatCurrency(totals.totalPagar);

  if (checkoutBtn) {
    checkoutBtn.disabled = state.cart.length === 0;
  }
}

// --- PROCESAR VENTA / CHECKOUT ---
async function processCheckout() {
  if (state.cart.length === 0) {
    showToast('El ticket no contiene artículos para facturar.', 'warning');
    return;
  }

  const validation = validateCustomerData(state.docType, { ...state.customer });
  if (!validation.isValid) {
    showToast(validation.errors[0], 'error');
    return;
  }

  for (const item of state.cart) {
    const prod = state.products.find(p => sameId(p.id, item.id));
    if (!prod || prod.stock < item.quantity) {
      showToast(`Stock insuficiente para "${item.name}". Disponible: ${prod ? prod.stock : 0}`, 'error');
      return;
    }
  }

  const checkoutBtn = document.getElementById('btn-checkout');
  if (checkoutBtn) checkoutBtn.disabled = true;

  const tipoDte = state.docType === 'CCF' ? '03' : '01';
  const applyRetention = state.docType === 'CCF' && state.applyRetention;
  const localTotals = calculateInvoiceTotals(state.cart, applyRetention);
  const customerData = validation.sanitizedCustomer;

  let created = null;
  let sale = null;

  try {
    if (api.enabled) {
      try {
        const cliente = await api.createCustomer({
          tipoDte,
          nombre: customerData.name,
          razonSocial: customerData.businessName,
          dui: customerData.docNumber,
          nit: customerData.nit,
          nrc: customerData.nrc,
          giro: customerData.giro,
          direccion: customerData.address,
          esGranContribuyente: applyRetention
        });

        created = await api.createSale({
          tipoDte,
          clienteId: cliente.clienteId,
          formaPago: state.paymentMethod,
          plazoCredito: state.paymentMethod === 'credit' ? '15 días' : null,
          esSimulado: true,
          items: state.cart.map(item => ({
            productoId: item.productoId ?? Number(item.id),
            cantidad: item.quantity
          }))
        });

        try {
          sale = await api.getSale(created.ventaId);
        } catch (detailError) {
          console.warn('[API] No se pudo leer el detalle de la venta.', detailError);
        }
      } catch (apiError) {
        console.warn('[API] No disponible al facturar; se usa modo local.', apiError);
        api.online = false;
        setApiStatus(false);
        showToast('API no disponible: la venta se guardó solo en este equipo.', 'warning');
      }
    }

    if (!sale) {
      const persistLocally = !created;

      if (persistLocally) {
        state.cart.forEach(item => {
          const prod = state.products.find(p => sameId(p.id, item.id));
          if (prod) prod.stock -= item.quantity;
        });
        state.saveProducts();
      }

      let voucherNumber = created?.numeroControl;
      if (!voucherNumber) {
        const seqNumber = state.docType === 'CCF' ? state.seqCcf : state.seqFac;
        voucherNumber = generateVoucherNumber(state.docType, seqNumber);
        if (persistLocally) {
          if (state.docType === 'CCF') state.seqCcf++;
          else state.seqFac++;
          state.saveSequences();
        }
      }

      sale = {
        id: `sale-${Date.now()}`,
        ventaId: created?.ventaId,
        voucherNumber,
        dteUUID: generateDTEUUID(),
        docType: state.docType,
        paymentMethod: state.paymentMethod,
        customer: customerData,
        items: localTotals.items,
        totals: localTotals,
        timestamp: new Date().toISOString()
      };

      if (persistLocally) {
        state.sales.unshift(sale);
        state.saveSales();

        const entryNumber = state.journalEntries.length + 1;
        const journalEntry = createJournalEntry(sale, entryNumber);
        state.journalEntries.unshift(journalEntry);
        state.saveJournal();
      }
    }

    state.cart = [];
    state.customer = {
      name: '',
      docNumber: '',
      businessName: '',
      nrc: '',
      nit: '',
      giro: '',
      address: ''
    };
    const paymentSelect = document.getElementById('payment-method');
    if (paymentSelect) paymentSelect.value = state.paymentMethod;

    ['cust-fac-name', 'cust-fac-doc', 'cust-ccf-name', 'cust-ccf-nrc', 'cust-ccf-nit', 'cust-ccf-giro', 'cust-ccf-address'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    if (created) {
      await syncFromApi({ silent: true });
      sale = state.sales.find(s => sameId(s.ventaId, created.ventaId)) || sale;
    }

    renderAll();
    showToast(`Venta confirmada. Comprobante: ${sale.voucherNumber}`, 'success');
    openVoucherModal(sale);
  } finally {
    if (checkoutBtn) checkoutBtn.disabled = false;
    renderCartTotals();
  }
}

// --- MÓDULO 2: LIBRO DIARIO CONTABLE ---
function renderAccountingView() {
  const container = document.getElementById('journal-entries-container');
  const summaryCount = document.getElementById('ledger-entry-count');
  const summaryDebit = document.getElementById('ledger-total-debit');
  const summaryCredit = document.getElementById('ledger-total-credit');
  const summaryBadge = document.getElementById('ledger-balance-badge');

  if (!container) return;

  const ledgerSummary = calculateLedgerTotals(state.journalEntries);

  if (summaryCount) summaryCount.textContent = ledgerSummary.entryCount;
  if (summaryDebit) summaryDebit.textContent = formatCurrency(ledgerSummary.accumulatedDebit);
  if (summaryCredit) summaryCredit.textContent = formatCurrency(ledgerSummary.accumulatedCredit);

  if (summaryBadge) {
    if (ledgerSummary.entryCount === 0) {
      summaryBadge.innerHTML = `<span class="px-2.5 py-1 rounded-full text-xs font-medium bg-brand-pearl text-ink/60">Sin movimientos</span>`;
    } else if (ledgerSummary.allBalanced) {
      summaryBadge.innerHTML = `
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-moss/10 text-moss border border-moss/20">
          <span class="w-2 h-2 rounded-full bg-moss"></span> Cuadrado: debe = haber
        </span>
      `;
    } else {
      summaryBadge.innerHTML = `
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <span class="w-2 h-2 rounded-full bg-rose-500"></span> Descuadre: ${formatCurrency(ledgerSummary.difference)}
        </span>
      `;
    }
  }

  if (state.journalEntries.length === 0) {
    container.innerHTML = `
      <div class="py-16 text-center text-ink/50 bg-white rounded-2xl border border-line">
        <svg class="w-14 h-14 mx-auto mb-3 text-ink/25" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path>
        </svg>
        <p class="text-base font-semibold text-ink/70">Acá aparecerán los asientos</p>
        <p class="text-xs text-ink/50 mt-1 max-w-md mx-auto">
          Cuando factures desde el POS, cada venta genera su partida doble con el IVA y el efectivo desglosados.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = state.journalEntries.map(entry => {
    const formattedDate = new Date(entry.timestamp).toLocaleString('es-SV', {
      dateStyle: 'medium',
      timeStyle: 'short'
    });

    return `
      <div class="app-panel hover:border-clay/40">
        <!-- Cabecera de la partida -->
        <div class="app-panel-head flex-wrap justify-between">
          <div class="flex items-center gap-3">
            <span class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white text-ink border border-line font-mono">
              Partida ${String(entry.entryNumber).padStart(4, '0')}
            </span>
            <span class="text-xs text-ink/55 font-medium">
              ${formattedDate}
            </span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-navy/10 text-brand-navy border border-brand-navy/20">
              Ref: ${entry.voucherNumber}
            </span>
          </div>

          <div>
            ${
              entry.isBalanced
                ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-moss bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
                    Cuadrada
                  </span>`
                : `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">
                    Descuadrada
                  </span>`
            }
          </div>
        </div>

        <!-- Tabla de Cuentas (Partida Doble) -->
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs">
            <thead class="app-table-head font-semibold text-[11px]">
              <tr>
                <th class="py-2 px-4 w-24">Código</th>
                <th class="py-2 px-4">Cuenta</th>
                <th class="py-2 px-4 text-right w-36">Debe</th>
                <th class="py-2 px-4 text-right w-36">Haber</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-line font-mono">
              ${entry.rows.map(row => `
                <tr class="hover:bg-brand-pearlLight transition-colors">
                  <td class="py-2.5 px-4 font-semibold text-ink/70">${row.code}</td>
                  <td class="py-2.5 px-4 font-sans">
                    <p class="font-semibold text-ink ${row.credit > 0 ? 'pl-4' : ''}">
                      ${row.credit > 0 ? 'a) ' : ''}${row.accountName}
                    </p>
                    <p class="text-[11px] text-ink/50 ${row.credit > 0 ? 'pl-8' : 'pl-3'}">
                      ${row.subCode} · ${row.subName}
                    </p>
                  </td>
                  <td class="py-2.5 px-4 text-right font-semibold app-num ${row.debit > 0 ? 'text-moss bg-moss/5' : 'text-ink/40'}">
                    ${row.debit > 0 ? formatCurrency(row.debit) : '—'}
                  </td>
                  <td class="py-2.5 px-4 text-right font-semibold app-num ${row.credit > 0 ? 'text-brand-navy bg-brand-navy/5' : 'text-ink/40'}">
                    ${row.credit > 0 ? formatCurrency(row.credit) : '—'}
                  </td>
                </tr>
              `).join('')}
            </tbody>
            <!-- Fila de Sumas Iguales -->
            <tfoot class="bg-brand-pearl font-mono font-bold text-ink border-t border-line">
              <tr>
                <td colspan="2" class="py-2 px-4 text-right font-sans text-xs text-ink/60">
                  Sumas iguales
                </td>
                <td class="py-2 px-4 text-right text-moss font-bold">
                  ${formatCurrency(entry.totalDebit)}
                </td>
                <td class="py-2 px-4 text-right text-moss font-bold">
                  ${formatCurrency(entry.totalCredit)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        <!-- Glosa -->
        <div class="px-5 py-2.5 bg-brand-pearlLight/60 border-t border-line text-xs text-ink/70 flex items-start gap-2">
          <span class="font-semibold text-ink/80 shrink-0">Concepto:</span>
          <p class="italic">${entry.glosa}</p>
        </div>
      </div>
    `;
  }).join('');
}

function formatShortDate(value) {
  if (!value) return '—';
  const normalized = String(value).length === 10 ? `${value}T12:00:00` : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('es-SV');
}

function buildManualJournalEntries() {
  const entries = [];

  state.purchases.forEach((purchase, index) => {
    entries.push({
      entryNumber: 900000 + index,
      timestamp: purchase.date,
      voucherNumber: purchase.docNumber || '',
      docType: purchase.docType || 'FAC',
      customerLabel: purchase.supplier,
      paymentMethod: 'cash',
      glosa: `Compra de mercaderías según ${purchase.docType} N° ${purchase.docNumber} de ${purchase.supplier}.`,
      rows: [
        {
          code: '1201',
          accountName: 'Inventarios',
          subCode: '120101',
          subName: 'Mercaderías',
          debit: purchase.baseGravada,
          credit: 0
        },
        {
          code: '1105',
          accountName: 'Pagos a Cuenta y Retenciones de Impuesto',
          subCode: '110501',
          subName: 'IVA Crédito Fiscal',
          debit: purchase.ivaCredito,
          credit: 0
        },
        {
          code: '2011',
          accountName: 'Proveedores',
          subCode: '201101',
          subName: 'Proveedores Nacionales',
          debit: 0,
          credit: purchase.total
        }
      ],
      totalDebit: purchase.total,
      totalCredit: purchase.total,
      isBalanced: true
    });
  });

  state.expenses.forEach((expense, index) => {
    entries.push({
      entryNumber: 950000 + index,
      timestamp: expense.date,
      voucherNumber: expense.id,
      docType: 'FAC',
      customerLabel: expense.provider || expense.category,
      paymentMethod: 'cash',
      glosa: `Gasto de ${expense.category}: ${expense.description}.`,
      rows: [
        {
          code: expense.category === 'Ventas' ? '7102' : '7101',
          accountName: expense.category === 'Ventas' ? 'Gastos de Ventas' : 'Gastos de Administración',
          subCode: '710101',
          subName: expense.description,
          debit: expense.baseGravada,
          credit: 0
        },
        {
          code: '1105',
          accountName: 'Pagos a Cuenta y Retenciones de Impuesto',
          subCode: '110501',
          subName: 'IVA Crédito Fiscal',
          debit: expense.ivaCredito,
          credit: 0
        },
        {
          code: '1101',
          accountName: 'Efectivo y Equivalentes de Efectivo',
          subCode: '110101',
          subName: 'Caja General - Terminal POS 01',
          debit: 0,
          credit: expense.total
        }
      ],
      totalDebit: expense.total,
      totalCredit: expense.total,
      isBalanced: true
    });
  });

  return entries;
}

function getReportingJournal() {
  return [...state.journalEntries, ...buildManualJournalEntries()];
}

// --- MÓDULO 2.5: REPORTES CONTABLES ---
function renderReportsView() {
  const trialBody = document.getElementById('report-trialbalance-tbody');
  if (!trialBody) return;

  const journalEntries = getReportingJournal();
  const trial = generateTrialBalance(journalEntries);
  const income = generateIncomeStatement(journalEntries);
  const balance = generateBalanceSheet(journalEntries);
  const f07 = generateF07Summary(state.sales);
  const libroMayor = generateLibroMayor(journalEntries);

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  const setHtml = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = value;
  };

  const pill = (text, tone) => {
    const tones = {
      ok: 'text-moss bg-emerald-50 border-emerald-200',
      warn: 'text-rose-700 bg-rose-50 border-rose-200',
      muted: 'text-ink/55 bg-brand-pearl border-line'
    };
    return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold border ${tones[tone]}">${text}</span>`;
  };
  const emptyRow = (cols, message) => `
    <tr>
      <td colspan="${cols}" class="py-10 text-center text-ink/50 text-xs">${message}</td>
    </tr>
  `;
  const isEmpty = journalEntries.length === 0;

  setText('report-trialbalance-count', trial.accounts.length);
  setText('report-trialbalance-debit', formatCurrency(trial.totalDebit));
  setText('report-trialbalance-credit', formatCurrency(trial.totalCredit));
  setText('report-trialbalance-difference', formatCurrency(trial.difference));
  setText('report-trialbalance-tfoot-debit', formatCurrency(trial.totalDebit));
  setText('report-trialbalance-tfoot-credit', formatCurrency(trial.totalCredit));
  setText('report-trialbalance-tfoot-deudor', formatCurrency(trial.accounts.reduce((sum, acc) => sum + acc.saldoDeudor, 0)));
  setText('report-trialbalance-tfoot-acreedor', formatCurrency(trial.accounts.reduce((sum, acc) => sum + acc.saldoAcreedor, 0)));
  setHtml(
    'report-trialbalance-badge',
    isEmpty ? pill('Sin movimientos', 'muted') : pill(trial.balanced ? 'Sumas iguales' : 'Descuadrado', trial.balanced ? 'ok' : 'warn')
  );

  trialBody.innerHTML = trial.accounts.length
    ? trial.accounts.map(acc => `
        <tr class="hover:bg-brand-pearlLight transition-colors">
          <td class="py-2.5 px-3 font-mono font-semibold text-ink/70">${acc.code}</td>
          <td class="py-2.5 px-3 font-sans">
            <p class="font-semibold text-ink">${acc.name}</p>
            <p class="text-[11px] text-ink/50">${acc.subCode} · ${acc.subName}</p>
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.totalDebit > 0 ? 'text-moss' : 'text-ink/35'}">
            ${acc.totalDebit > 0 ? formatCurrency(acc.totalDebit) : '—'}
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.totalCredit > 0 ? 'text-brand-navy' : 'text-ink/35'}">
            ${acc.totalCredit > 0 ? formatCurrency(acc.totalCredit) : '—'}
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.saldoDeudor > 0 ? 'text-ink' : 'text-ink/35'}">
            ${acc.saldoDeudor > 0 ? formatCurrency(acc.saldoDeudor) : '—'}
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.saldoAcreedor > 0 ? 'text-ink' : 'text-ink/35'}">
            ${acc.saldoAcreedor > 0 ? formatCurrency(acc.saldoAcreedor) : '—'}
          </td>
        </tr>
      `).join('')
    : emptyRow(6, 'Cuando factures desde el POS, acá aparecerán las cuentas con sus sumas y saldos.');

  setText('report-income-revenue', formatCurrency(income.totalRevenue));
  setText('report-income-cost', formatCurrency(income.totalCost));
  setText('report-income-expense', formatCurrency(income.totalExpense));
  setText('report-income-net', formatCurrency(income.utilidadNeta));
  setText('report-income-revenue-total', formatCurrency(income.totalRevenue));
  setText('report-income-cost-total', formatCurrency(income.totalCost));
  setText('report-income-expense-total', formatCurrency(income.totalExpense));
  setHtml('report-income-badge', isEmpty ? pill('Sin movimientos', 'muted') : pill('Uso interno', 'ok'));

  const accountRows = list => list.length
    ? list.map(acc => `
        <tr class="hover:bg-brand-pearlLight transition-colors">
          <td class="py-2.5 px-3 font-sans">
            <p class="font-semibold text-ink">${acc.name}</p>
            <p class="font-mono text-[11px] text-ink/50">${acc.code} · ${acc.subCode}</p>
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-ink">${formatCurrency(acc.saldoNatural)}</td>
        </tr>
      `).join('')
    : emptyRow(2, 'Sin movimientos');

  setHtml('report-income-revenue-tbody', accountRows(income.revenueAccounts));
  setHtml('report-income-cost-tbody', accountRows(income.costAccounts));
  setHtml('report-income-expense-tbody', accountRows(income.expenseAccounts));

  setText('report-balance-assets', formatCurrency(balance.totalAssets));
  setText('report-balance-liabilities', formatCurrency(balance.totalLiabilities));
  setText('report-balance-equity', formatCurrency(balance.totalEquity));
  setText('report-balance-total-right', formatCurrency(balance.totalLiabilitiesAndEquity));
  setText('report-balance-assets-total', formatCurrency(balance.totalAssets));
  setText('report-balance-liabilities-total', formatCurrency(balance.totalLiabilitiesAndEquity));
  setHtml(
    'report-balance-badge',
    isEmpty ? pill('Sin movimientos', 'muted') : pill(balance.balanced ? 'Balance cuadrado' : 'No cuadra', balance.balanced ? 'ok' : 'warn')
  );

  setHtml('report-balance-assets-tbody', accountRows(balance.assets));
  setHtml('report-balance-liabilities-tbody', accountRows(balance.liabilities));
  setHtml('report-balance-equity-tbody', `
    ${accountRows(balance.equityAccounts)}
    <tr class="bg-brand-pearlLight/60 font-semibold">
      <td class="py-2.5 px-3 font-sans">
        <p class="font-semibold text-ink">Utilidad del ejercicio</p>
        <p class="font-mono text-[11px] text-ink/50">3101 · Resultado acumulado</p>
      </td>
      <td class="py-2.5 px-3 text-right font-mono app-num text-brand-navy">${formatCurrency(balance.utilidadNeta)}</td>
    </tr>
  `);

  setText('report-f07-consumidor', formatCurrency(f07.ventasConsumidorFinal));
  setText('report-f07-debito-consumidor', formatCurrency(f07.debitoConsumidorFinal));
  setText('report-f07-contribuyentes', formatCurrency(f07.ventasContribuyentes));
  setText('report-f07-debito-contribuyentes', formatCurrency(f07.debitoContribuyentes));
  setText('report-f07-total-ventas', formatCurrency(f07.totalVentasGravadas));
  setText('report-f07-total-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('report-f07-retenciones', formatCurrency(f07.totalRetenciones1));
  setText('report-f07-neto', formatCurrency(f07.impuestoNetoAPagar));
  setText('report-f07-tfoot-ventas', formatCurrency(f07.totalVentasGravadas));
  setText('report-f07-tfoot-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('report-f07-count', `${state.sales.length} ${state.sales.length === 1 ? 'venta' : 'ventas'}`);

  // Libro Mayor en esquemas T: se muestran las 23 cuentas del plan, tengan o no movimiento.
  setText('report-taccounts-count', libroMayor.length);
  setText('report-taccounts-active', libroMayor.filter(acc => acc.hasMovements).length);
  // La cuenta resumen #1 consolida Caja + Bancos; se excluye para no duplicar movimientos.
  const cuentasDetalle = libroMayor.filter(acc => !acc.esResumen);
  setText('report-taccounts-debit', formatCurrency(roundCurrency(cuentasDetalle.reduce((sum, acc) => sum + acc.totalDebit, 0))));
  setText('report-taccounts-credit', formatCurrency(roundCurrency(cuentasDetalle.reduce((sum, acc) => sum + acc.totalCredit, 0))));
  setHtml(
    'report-taccounts-badge',
    isEmpty ? pill('Sin movimientos', 'muted') : pill('Libro mayor actualizado', 'ok')
  );

  const tAccountsGrid = document.getElementById('report-taccounts-grid');
  if (tAccountsGrid) {
    const moveRow = (mov, side) => `
      <div class="flex items-baseline justify-between gap-2 py-1 border-b border-line/70 last:border-0">
        <span class="text-[10px] font-mono text-ink/45 truncate">
          P${String(mov.entryNumber).padStart(4, '0')}${mov.voucherNumber ? ` · ${mov.voucherNumber}` : ''}
        </span>
        <span class="font-mono font-semibold app-num ${side === 'debit' ? 'text-moss' : 'text-brand-navy'}">
          ${formatCurrency(mov.amount)}
        </span>
      </div>
    `;

    tAccountsGrid.innerHTML = libroMayor.map(acc => {
      const saldoLabel = acc.saldoDeudor > 0
        ? 'Saldo deudor'
        : acc.saldoAcreedor > 0
          ? 'Saldo acreedor'
          : acc.hasMovements
            ? 'Saldada'
            : 'Sin movimiento';
      const saldoValor = acc.saldoDeudor > 0
        ? formatCurrency(acc.saldoDeudor)
        : acc.saldoAcreedor > 0
          ? formatCurrency(acc.saldoAcreedor)
          : '—';

      return `
        <article class="app-panel overflow-hidden">
          <div class="px-3 py-2.5 border-b border-line bg-brand-pearlLight/50">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-xs font-bold text-ink leading-tight truncate">${acc.name}</p>
                <p class="text-[10px] text-ink/50 truncate">${acc.subName}</p>
              </div>
              <span class="shrink-0 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold text-ink/55 bg-brand-pearl border border-line">#${acc.numero}</span>
            </div>
            <p class="mt-1 font-mono text-[10px] text-ink/55">${acc.code} · ${acc.subCode} · ${acc.type}</p>
            ${acc.esResumen ? `<p class="mt-0.5 text-[10px] text-clay">Resumen de ${acc.incluye.join(' + ')}</p>` : ''}
          </div>
          <div class="grid grid-cols-2 text-xs">
            <div class="px-3 py-2 border-r-2 border-ink/70 min-h-[84px]">
              <p class="app-kicker !text-[10px] text-moss mb-1">Debe</p>
              <div class="border-t border-ink/60 pt-1">
                ${acc.debits.length ? acc.debits.map(mov => moveRow(mov, 'debit')).join('') : '<p class="text-ink/30 font-mono text-[11px] pt-1">—</p>'}
              </div>
            </div>
            <div class="px-3 py-2 min-h-[84px]">
              <p class="app-kicker !text-[10px] text-brand-navy mb-1">Haber</p>
              <div class="border-t border-ink/60 pt-1">
                ${acc.credits.length ? acc.credits.map(mov => moveRow(mov, 'credit')).join('') : '<p class="text-ink/30 font-mono text-[11px] pt-1">—</p>'}
              </div>
            </div>
          </div>
          <div class="grid grid-cols-2 divide-x divide-line border-t border-line bg-brand-pearl font-mono font-bold text-xs">
            <div class="px-3 py-2 text-right text-moss app-num">${formatCurrency(acc.totalDebit)}</div>
            <div class="px-3 py-2 text-right text-brand-navy app-num">${formatCurrency(acc.totalCredit)}</div>
          </div>
          <div class="px-3 py-2 border-t border-line flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold text-ink/60">${saldoLabel}</span>
            <span class="font-mono font-bold app-num ${acc.hasMovements ? 'text-ink' : 'text-ink/35'}">${saldoValor}</span>
          </div>
        </article>
      `;
    }).join('');
  }
}

// --- MÓDULO 2.6: LIBROS FISCALES Y LIQUIDACIÓN ---
function renderFiscalView() {
  const purchaseBody = document.getElementById('purchase-tbody');
  if (!purchaseBody) return;

  const setText = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  const setHtml = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = value;
  };
  const pill = (text, tone) => {
    const tones = {
      ok: 'text-moss bg-emerald-50 border-emerald-200',
      warn: 'text-rose-700 bg-rose-50 border-rose-200',
      info: 'text-brand-navy bg-blue-50 border-blue-200',
      muted: 'text-ink/55 bg-brand-pearl border-line'
    };
    return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold border ${tones[tone]}">${text}</span>`;
  };
  const emptyRow = (cols, message) => `
    <tr>
      <td colspan="${cols}" class="py-10 text-center text-ink/50 text-xs">${message}</td>
    </tr>
  `;

  const sum = (list, key) => roundCurrency(list.reduce((acc, item) => acc + (Number(item[key]) || 0), 0));
  const sumSale = (list, key) => roundCurrency(list.reduce((acc, sale) => acc + (Number(sale.totals?.[key]) || 0), 0));
  const purchaseBase = sum(state.purchases, 'baseGravada');
  const purchaseIva = sum(state.purchases, 'ivaCredito');
  const expenseBase = sum(state.expenses, 'baseGravada');
  const expenseIva = sum(state.expenses, 'ivaCredito');
  const creditoTotal = roundCurrency(purchaseIva + expenseIva);
  const f07 = generateF07Summary(state.sales);
  const ccfSales = state.sales.filter(sale => sale.docType === 'CCF');
  const retentionSales = ccfSales.filter(sale => sale.totals?.retencion1 > 0);
  const ivaNeto = roundCurrency(f07.totalDebitoFiscal - creditoTotal - f07.totalRetenciones1);

  setText('purchase-count', state.purchases.length);
  setText('purchase-base-total', formatCurrency(purchaseBase));
  setText('purchase-iva-total', formatCurrency(purchaseIva));
  setText('purchase-total-total', formatCurrency(roundCurrency(purchaseBase + purchaseIva)));

  purchaseBody.innerHTML = state.purchases.length
    ? state.purchases.map(p => `
        <tr class="hover:bg-brand-pearlLight transition-colors">
          <td class="py-2.5 px-3 font-mono text-ink/60">${formatShortDate(p.date)}</td>
          <td class="py-2.5 px-3 font-semibold text-ink/70">${p.docType}</td>
          <td class="py-2.5 px-3 font-mono text-ink/70">${p.docNumber}</td>
          <td class="py-2.5 px-3">
            <p class="font-semibold text-ink">${p.supplier}</p>
            <p class="text-[11px] text-ink/50">${p.registration || 'Sin NIT/NRC'}</p>
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(p.baseGravada)}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num text-moss">${formatCurrency(p.ivaCredito)}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-brand-navy">${formatCurrency(p.total)}</td>
          <td class="py-2.5 px-3 text-center">
            <button onclick="window.deletePurchase('${p.id}')" class="text-[11px] font-semibold text-rose-700 hover:text-rose-900">Eliminar</button>
          </td>
        </tr>
      `).join('')
    : emptyRow(8, 'Registra tu primera compra con el formulario de arriba.');

  setText('fiscal-sales-count', ccfSales.length);
  setText('fiscal-sales-base', formatCurrency(sumSale(ccfSales, 'baseGravada')));
  setText('fiscal-sales-iva', formatCurrency(sumSale(ccfSales, 'ivaDebito')));
  setText('fiscal-sales-total', formatCurrency(sumSale(ccfSales, 'totalPagar')));

  const salesBody = document.getElementById('fiscal-sales-tbody');
  if (salesBody) {
    salesBody.innerHTML = ccfSales.length
      ? ccfSales.map(sale => {
          const customer = sale.customer || {};
          const registration = customer.nrc || customer.nit || '—';
          const totals = sale.totals || {};
          return `
            <tr class="hover:bg-brand-pearlLight transition-colors">
              <td class="py-2.5 px-3 font-mono text-ink/60">${formatShortDate(sale.timestamp)}</td>
              <td class="py-2.5 px-3 font-mono font-semibold text-ink/70">${sale.voucherNumber || '—'}</td>
              <td class="py-2.5 px-3">
                <p class="font-semibold text-ink">${customer.businessName || customer.name || 'Consumidor Final'}</p>
                <p class="text-[11px] text-ink/50">${customer.giro || '—'}</p>
              </td>
              <td class="py-2.5 px-3 font-mono text-ink/70">${registration}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(totals.baseGravada)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num text-moss">${formatCurrency(totals.ivaDebito)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-brand-navy">${formatCurrency(totals.totalPagar)}</td>
            </tr>
          `;
        }).join('')
      : emptyRow(7, 'Todavía no hay comprobantes de crédito fiscal emitidos.');
  }

  setText('fiscal-ret-count', retentionSales.length);
  setText('fiscal-ret-base', formatCurrency(sumSale(retentionSales, 'baseGravada')));
  setText('fiscal-ret-iva', formatCurrency(sumSale(retentionSales, 'ivaDebito')));
  setText('fiscal-ret-total', formatCurrency(sumSale(retentionSales, 'retencion1')));

  const retentionBody = document.getElementById('fiscal-ret-tbody');
  if (retentionBody) {
    retentionBody.innerHTML = retentionSales.length
      ? retentionSales.map(sale => {
          const customer = sale.customer || {};
          const totals = sale.totals || {};
          return `
            <tr class="hover:bg-brand-pearlLight transition-colors">
              <td class="py-2.5 px-3 font-mono text-ink/60">${formatShortDate(sale.timestamp)}</td>
              <td class="py-2.5 px-3 font-mono font-semibold text-ink/70">${sale.voucherNumber || '—'}</td>
              <td class="py-2.5 px-3 font-semibold text-ink">${customer.businessName || customer.name || '—'}</td>
              <td class="py-2.5 px-3 font-mono text-ink/70">${customer.nrc || customer.nit || '—'}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(totals.baseGravada)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(totals.ivaDebito)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-clay">${formatCurrency(totals.retencion1)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num text-brand-navy">${formatCurrency(totals.totalPagar)}</td>
            </tr>
          `;
        }).join('')
      : emptyRow(8, 'No hay ventas con retención del 1%. Aplica solo en CCF con base ≥ $100.');
  }

  setText('expense-count', state.expenses.length);
  setText('expense-base-total', formatCurrency(expenseBase));
  setText('expense-iva-total', formatCurrency(expenseIva));
  setText('expense-total-total', formatCurrency(roundCurrency(expenseBase + expenseIva)));

  const expenseBody = document.getElementById('expense-tbody');
  if (expenseBody) {
    expenseBody.innerHTML = state.expenses.length
      ? state.expenses.map(expense => `
          <tr class="hover:bg-brand-pearlLight transition-colors">
            <td class="py-2.5 px-3 font-mono text-ink/60">${formatShortDate(expense.date)}</td>
            <td class="py-2.5 px-3">
              <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-pearl text-ink/70 border border-line">${expense.category}</span>
            </td>
            <td class="py-2.5 px-3 font-semibold text-ink">${expense.description}</td>
            <td class="py-2.5 px-3 text-ink/60">${expense.provider || '—'}</td>
            <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(expense.baseGravada)}</td>
            <td class="py-2.5 px-3 text-right font-mono app-num text-moss">${formatCurrency(expense.ivaCredito)}</td>
            <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-brand-navy">${formatCurrency(expense.total)}</td>
            <td class="py-2.5 px-3 text-center">
              <button onclick="window.deleteExpense('${expense.id}')" class="text-[11px] font-semibold text-rose-700 hover:text-rose-900">Eliminar</button>
            </td>
          </tr>
        `).join('')
      : emptyRow(8, 'Registra tu primer gasto con el formulario de arriba.');
  }

  setText('iva-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('iva-credito-compras', formatCurrency(purchaseIva));
  setText('iva-credito-gastos', formatCurrency(expenseIva));
  setText('iva-credito-total', formatCurrency(creditoTotal));
  setText('iva-retenciones', formatCurrency(f07.totalRetenciones1));
  setText('iva-neto-label', ivaNeto >= 0 ? 'IVA a pagar' : 'IVA a favor');
  setText('iva-neto', formatCurrency(Math.abs(ivaNeto)));
  setHtml('iva-badge', pill(
    ivaNeto >= 0 ? 'Resultado a pagar' : 'Resultado a favor',
    ivaNeto >= 0 ? 'warn' : 'info'
  ));

  setText('iva-detail-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('iva-detail-compras', formatCurrency(purchaseIva));
  setText('iva-detail-gastos', formatCurrency(expenseIva));
  setText('iva-detail-credito', formatCurrency(creditoTotal));
  setText('iva-detail-retenciones', formatCurrency(f07.totalRetenciones1));
  setText('iva-detail-neto', formatCurrency(ivaNeto));
}

window.deletePurchase = function(id) {
  state.purchases = state.purchases.filter(item => item.id !== id);
  state.savePurchases();
  renderFiscalView();
  renderReportsView();
  showToast('Compra eliminada.', 'success');
};

window.deleteExpense = function(id) {
  state.expenses = state.expenses.filter(item => item.id !== id);
  state.saveExpenses();
  renderFiscalView();
  renderReportsView();
  showToast('Gasto eliminado.', 'success');
};

// --- MÓDULO 3: HISTORIAL DE VENTAS ---
function renderSalesView() {
  const container = document.getElementById('sales-history-tbody');
  const countEl = document.getElementById('sales-stat-count');
  const baseEl = document.getElementById('sales-stat-base');
  const ivaEl = document.getElementById('sales-stat-iva');
  const totalEl = document.getElementById('sales-stat-total');

  if (!container) return;

  const totalBase = state.sales.reduce((acc, s) => acc + s.totals.baseGravada, 0);
  const totalIva = state.sales.reduce((acc, s) => acc + s.totals.ivaDebito, 0);
  const totalPagar = state.sales.reduce((acc, s) => acc + s.totals.totalPagar, 0);

  if (countEl) countEl.textContent = state.sales.length;
  if (baseEl) baseEl.textContent = formatCurrency(totalBase);
  if (ivaEl) ivaEl.textContent = formatCurrency(totalIva);
  if (totalEl) totalEl.textContent = formatCurrency(totalPagar);

  if (state.sales.length === 0) {
    container.innerHTML = `
      <tr>
        <td colspan="8" class="py-12 text-center text-ink/50">
          Todavía no hay ventas en esta sesión.
        </td>
      </tr>
    `;
    return;
  }

  container.innerHTML = state.sales.map(s => {
    const dateStr = new Date(s.timestamp).toLocaleString('es-SV', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
    const clientName = s.docType === 'CCF' ? s.customer.businessName : (s.customer.name || 'Consumidor Final');

    return `
      <tr class="hover:bg-brand-pearlLight transition-colors">
        <td class="py-3 px-4 font-mono font-bold text-brand-navy">${s.voucherNumber}</td>
        <td class="py-3 px-4 text-ink/55 text-xs">${dateStr}</td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
            s.docType === 'CCF' ? 'bg-clay/10 text-clay border border-clay/20' : 'bg-brand-navy/10 text-brand-navy border border-brand-navy/20'
          }">
            ${s.docType === 'CCF' ? 'Crédito fiscal' : 'Factura'}
          </span>
        </td>
        <td class="py-3 px-4 font-medium text-ink text-xs max-w-[180px] truncate" title="${clientName}">
          ${clientName}
        </td>
        <td class="py-3 px-4 font-mono text-right text-xs">${formatCurrency(s.totals.baseGravada)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs text-clay">${formatCurrency(s.totals.ivaDebito)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs ${s.totals.retencion1 > 0 ? 'text-rose-600 font-semibold' : 'text-ink/40'}">
          ${s.totals.retencion1 > 0 ? formatCurrency(s.totals.retencion1) : '—'}
        </td>
        <td class="py-3 px-4 font-mono font-bold text-right text-xs text-brand-navy">${formatCurrency(s.totals.totalPagar)}</td>
        <td class="py-3 px-4 text-center">
          <button
            class="text-ink/70 hover:text-clay bg-brand-pearl hover:bg-white border border-line px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1 mx-auto"
            onclick="window.viewSaleVoucher('${s.id}')"
            title="Ver comprobante"
          >
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"></path>
            </svg>
            Ver
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

window.viewSaleVoucher = function(saleId) {
  const sale = state.sales.find(s => String(s.id) === String(saleId));
  if (sale) {
    openVoucherModal(sale);
  } else {
    showToast('No se encontró la venta para mostrar el comprobante.', 'warning');
  }
};

// --- MÓDULO 4: INVENTARIO ---
function renderInventoryView() {
  const container = document.getElementById('inventory-tbody');
  const statTotalItems = document.getElementById('inv-stat-items');
  const statLowStock = document.getElementById('inv-stat-low');

  if (!container) return;

  const totalStock = state.products.reduce((acc, p) => acc + p.stock, 0);
  const lowStockCount = state.products.filter(p => p.stock > 0 && p.stock <= 2).length;

  if (statTotalItems) statTotalItems.textContent = totalStock;
  if (statLowStock) statLowStock.textContent = lowStockCount;

  container.innerHTML = state.products.map(p => {
    const priceWithIva = p.price * (1 + TAX_CONFIG.IVA_RATE);
    const isOutOfStock = p.stock <= 0;
    const isLow = p.stock > 0 && p.stock <= 2;

    const photo = p.image || INITIAL_PRODUCTS.find(item => item.code === p.code)?.image || '';
    const thumb = photo
      ? `<img src="${photo}" alt="" class="w-10 h-10 rounded-lg object-cover bg-brand-pearl shrink-0">`
      : `<span class="w-10 h-10 rounded-lg bg-brand-pearl text-ink flex items-center justify-center shrink-0">${getProductIcon(p.icon)}</span>`;

    return `
      <tr class="hover:bg-brand-pearlLight transition-colors">
        <td class="py-3 px-4 font-mono font-bold text-ink/70">${p.code}</td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-3">
            ${thumb}
            <div class="min-w-0">
              <p class="font-semibold text-ink text-xs">${p.name}</p>
              <p class="text-[11px] text-ink/55">${p.description}</p>
            </div>
          </div>
        </td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-pearl text-ink/70 border border-line">
            ${p.category}
          </span>
        </td>
        <td class="py-3 px-4 font-mono text-right text-xs">${formatCurrency(p.price)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs font-semibold text-brand-navy">${formatCurrency(priceWithIva)}</td>
        <td class="py-3 px-4 text-center">
          <span class="font-mono font-bold text-sm ${isOutOfStock ? 'text-rose-600' : isLow ? 'text-clay' : 'text-ink'}">
            ${p.stock}
          </span>
        </td>
        <td class="py-3 px-4 text-center">
          ${
            isOutOfStock
              ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700">Agotado</span>'
              : isLow
              ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-clay/15 text-clay">Poco stock</span>'
              : '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-moss/10 text-moss">Disponible</span>'
          }
        </td>
        <td class="py-3 px-4 text-center">
          <button
            class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-brand-pearl hover:bg-white border border-line text-ink/70 hover:text-clay"
            onclick="window.openRestockModal('${p.id}')"
            title="Reponer stock"
          >
            Reponer
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

window.openRestockModal = function(productId) {
  const product = state.products.find(item => String(item.id) === String(productId));
  const modal = document.getElementById('restock-modal');
  const nameEl = document.getElementById('restock-product-name');
  const input = document.getElementById('restock-quantity');
  if (!product || !modal || !nameEl || !input) return;

  state.pendingRestockId = productId;
  nameEl.textContent = product.name;
  input.value = '';
  modal.classList.remove('hidden');
  input.focus();
};

// --- MODAL DE COMPROBANTE TRIBUTARIO (DTE) ---
function openVoucherModal(sale) {
  state.activeModalVoucher = sale;
  const modal = document.getElementById('voucher-modal');
  const content = document.getElementById('voucher-printable-content');
  if (!modal || !content) return;

  const isCCF = sale.docType === 'CCF';
  const formattedDate = new Date(sale.timestamp).toLocaleString('es-SV', {
    dateStyle: 'long',
    timeStyle: 'medium'
  });
  const amountWords = numberToWords(sale.totals.totalPagar);

  content.innerHTML = `
    <!-- Encabezado -->
    <div class="border-b border-line pb-4 mb-4">
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-start gap-3">
          <div class="w-14 h-14 rounded-xl bg-brand-navy text-brand-pearl flex items-center justify-center font-bold text-2xl shrink-0">
            PO
          </div>
          <div>
            <h1 class="text-base font-semibold text-ink leading-tight">${TAX_CONFIG.COMPANY.name}</h1>
            <p class="text-xs font-medium text-clay">${TAX_CONFIG.COMPANY.tradeName}</p>
            <p class="text-[11px] text-ink/60 leading-tight mt-0.5">${TAX_CONFIG.COMPANY.giro}</p>
            <p class="text-[11px] text-ink/60 leading-tight mt-0.5">
              ${TAX_CONFIG.COMPANY.address} · Tel: ${TAX_CONFIG.COMPANY.phone}
            </p>
            <div class="flex items-center gap-3 text-[11px] font-mono text-ink/70 mt-1 font-medium">
              <span>NIT: ${TAX_CONFIG.COMPANY.nit}</span>
              <span>NRC: ${TAX_CONFIG.COMPANY.nrc}</span>
            </div>
          </div>
        </div>

        <div class="border border-line rounded-xl p-3 text-center bg-brand-pearlLight min-w-[220px]">
          <p class="text-[11px] font-semibold text-clay">Documento de demostración</p>
          <h2 class="text-sm font-semibold text-ink py-1 border-y border-line my-1">
            ${isCCF ? 'Crédito fiscal' : 'Factura de consumidor final'}
          </h2>
          <p class="text-sm font-bold font-mono text-ink">${sale.voucherNumber}</p>
          <p class="text-[11px] font-mono text-ink/50 mt-1">Simulado · El Salvador</p>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2 mt-3 pt-2 border-t border-line text-[11px] font-mono text-ink/70 bg-brand-pearlLight p-2 rounded-lg">
        <div>
          <span class="font-semibold text-ink/80">UUID (simulado):</span><br/>
          <span class="break-all text-brand-navy font-medium">${sale.dteUUID}</span>
        </div>
        <div>
          <span class="font-semibold text-ink/80">Emitido el:</span><br/>
          <span>${formattedDate}</span>
        </div>
      </div>
    </div>

    <!-- Cliente -->
    <div class="bg-brand-pearlLight border border-line rounded-xl p-3 mb-4 text-xs">
      <div class="grid grid-cols-2 gap-x-4 gap-y-1.5">
        <div>
          <span class="text-ink/55 font-medium">Cliente:</span>
          <p class="font-semibold text-ink">${isCCF ? sale.customer.businessName : (sale.customer.name || 'Consumidor Final')}</p>
        </div>
        <div>
          <span class="text-ink/55 font-medium">${isCCF ? 'NRC:' : 'DUI / documento:'}</span>
          <p class="font-mono font-semibold text-ink">${isCCF ? sale.customer.nrc : (sale.customer.docNumber || 'Sin consignar')}</p>
        </div>
        ${
          isCCF
            ? `
          <div>
            <span class="text-ink/55 font-medium">NIT / DUI:</span>
            <p class="font-mono text-ink">${sale.customer.nit || '—'}</p>
          </div>
          <div>
            <span class="text-ink/55 font-medium">Giro:</span>
            <p class="text-ink">${sale.customer.giro || '—'}</p>
          </div>
          <div class="col-span-2">
            <span class="text-ink/55 font-medium">Dirección:</span>
            <p class="text-ink">${sale.customer.address || 'San Miguel, El Salvador'}</p>
          </div>
        `
            : ''
        }
      </div>
    </div>

    <!-- Productos -->
    <div class="border border-line rounded-xl overflow-hidden mb-4">
      <table class="w-full text-xs text-left">
        <thead class="bg-brand-pearl text-ink/70 font-semibold text-[11px]">
          <tr>
            <th class="py-2 px-3 text-center w-12">Cant.</th>
            <th class="py-2 px-3 w-20">Código</th>
            <th class="py-2 px-3">Producto</th>
            <th class="py-2 px-3 text-right w-24">Precio</th>
            <th class="py-2 px-3 text-right w-28">Base</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-line font-mono">
          ${sale.items.map(item => `
            <tr>
              <td class="py-2 px-3 text-center font-semibold text-ink">${item.quantity}</td>
              <td class="py-2 px-3 text-ink/50 text-[11px]">${item.code}</td>
              <td class="py-2 px-3 font-sans">
                <p class="font-semibold text-ink">${item.name}</p>
                <p class="text-[10px] text-ink/50">${item.warranty || 'Garantía legal'}</p>
              </td>
              <td class="py-2 px-3 text-right text-ink/70">${formatCurrency(item.price)}</td>
              <td class="py-2 px-3 text-right font-semibold text-ink">${formatCurrency(item.lineBase)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <!-- Montos -->
    <div class="grid grid-cols-2 gap-4 items-start mb-4">
      <div class="p-3 bg-brand-pearlLight border border-line rounded-xl text-xs">
        <span class="text-[11px] font-semibold text-ink/60 block mb-1">Monto en letras</span>
        <p class="font-semibold text-ink text-[11px] leading-snug">${amountWords}</p>

        <div class="mt-3 pt-3 border-t border-line flex items-center gap-3">
          <div class="w-16 h-16 bg-white border border-line p-1 flex items-center justify-center shrink-0">
            <svg class="w-14 h-14 text-ink" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2 2h8v8H2V2zm2 2v4h4V4H4zm10-2h8v8h-8V2zm2 2v4h4V4h-4zM2 14h8v8H2v-8zm2 2v4h4v-4H4zm14 0h-4v2h2v2h-2v2h4v-2h2v-2h-2v-2zm-2 2h2v2h-2v-2zM14 14h2v2h-2v-2zm4 4v4h4v-4h-4z"/>
            </svg>
          </div>
          <div class="text-[11px] text-ink/55 leading-tight">
            <p class="font-semibold text-ink/80">Código ilustrativo</p>
            <p class="mt-0.5">Es decorativo: no permite consulta real ante Hacienda.</p>
          </div>
        </div>
      </div>

      <div class="border border-line rounded-xl overflow-hidden font-mono text-xs">
        <div class="p-2.5 flex justify-between bg-brand-pearlLight border-b border-line">
          <span class="text-ink/70 font-sans font-medium">Base gravada:</span>
          <span class="font-semibold text-ink">${formatCurrency(sale.totals.baseGravada)}</span>
        </div>
        <div class="p-2.5 flex justify-between bg-white border-b border-line">
          <span class="text-ink/70 font-sans font-medium">IVA 13%:</span>
          <span class="font-semibold text-clay">${formatCurrency(sale.totals.ivaDebito)}</span>
        </div>
        <div class="p-2.5 flex justify-between bg-brand-pearlLight border-b border-line">
          <span class="text-ink/70 font-sans font-medium">Subtotal con IVA:</span>
          <span class="font-semibold text-ink">${formatCurrency(sale.totals.subtotalConIva)}</span>
        </div>
        ${
          sale.totals.retencion1 > 0
            ? `
          <div class="p-2.5 flex justify-between bg-rose-50 border-b border-line text-rose-700">
            <span class="font-sans font-medium">Retención 1%:</span>
            <span class="font-semibold">- ${formatCurrency(sale.totals.retencion1)}</span>
          </div>
        `
            : ''
        }
        <div class="p-3 flex justify-between bg-ink text-white items-baseline">
          <span class="font-sans font-semibold text-sm">Total a pagar</span>
          <span class="font-bold text-lg font-mono">${formatCurrency(sale.totals.totalPagar)}</span>
        </div>
      </div>
    </div>

    <div class="text-[11px] text-ink/50 text-center border-t border-line pt-3 leading-relaxed">
      <p>Comercial Perla de Oriente S.A. de C.V. · Ventas, facturas y libros.</p>
      <p>Documento simulado para demostración. No es un DTE y no fue enviado a Hacienda.</p>
    </div>
  `;

  modal.classList.remove('hidden');
}

function closeVoucherModal() {
  const modal = document.getElementById('voucher-modal');
  if (modal) {
    modal.classList.add('hidden');
  }
  state.activeModalVoucher = null;
}

// --- NOTIFICACIONES TOAST ---
function showToast(message, type = 'info') {
  const toast = document.getElementById('toast-notification');
  const toastMsg = document.getElementById('toast-message');
  const toastIcon = document.getElementById('toast-icon');
  if (!toast || !toastMsg) return;

  toastMsg.textContent = message;

  let bgClass = 'bg-ink border-ink text-white';
  if (type === 'success') bgClass = 'bg-moss border-moss text-white';
  if (type === 'warning') bgClass = 'bg-clay border-clay text-white';
  if (type === 'error') bgClass = 'bg-rose-700 border-rose-500 text-white';

  toast.className = `fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl border shadow-xl transition-all duration-300 transform ${bgClass}`;
  toast.classList.remove('opacity-0', 'translate-y-4', 'pointer-events-none');

  clearTimeout(toast._timeout);
  toast._timeout = setTimeout(() => {
    toast.classList.add('opacity-0', 'translate-y-4', 'pointer-events-none');
  }, 3500);
}

// Helper para iconos SVG en tarjetas de producto
function getProductIcon(type) {
  switch (type) {
    case 'sofa':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 11V7a2 2 0 012-2h12a2 2 0 012 2v4m-16 0a3 3 0 003 3h10a3 3 0 003-3m-16 0v7a2 2 0 002 2h1a2 2 0 002-2v-2h8v2a2 2 0 002 2h1a2 2 0 002-2v-7"></path></svg>`;
    case 'table':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 10h18M5 10v10M19 10v10M8 10V4h8v6"></path></svg>`;
    case 'bed':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 12l2-6h14l2 6M3 12v7a1 1 0 001 1h16a1 1 0 001-1v-7M3 12h18M6 8h4v4H6z"></path></svg>`;
    case 'wardrobe':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 4h14v16H5zM12 4v16M9 12h.01M15 12h.01"></path></svg>`;
    case 'fridge':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 3h12a1 1 0 011 1v16a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1zM5 10h14M8 6v2M8 14v4"></path></svg>`;
    case 'washing-machine':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 3h14v18H5zM12 17a4 4 0 100-8 4 4 0 000 8zm-4-11h.01M10 6h.01M16 6h2"></path></svg>`;
    case 'cooker':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 4h14v16H5zM8 7h.01M12 7h.01M16 7h.01M8 11h8v6H8z"></path></svg>`;
    case 'microwave':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 6h18v12H3zM6 10h8v5H6zm11-1h2M17 12h2M17 15h2"></path></svg>`;
    case 'tv':
    case 'tv-large':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path></svg>`;
    case 'speaker':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15.536 8.464a5 5 0 010 7.072M17.95 6.05a8 8 0 010 11.9M6 9H4a1 1 0 00-1 1v4a1 1 0 001 1h2l4 4V5L6 9z"></path></svg>`;
    case 'ac':
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 6h18v6H3zm4 9l1 3m4-3l1 3m4-3l1 3"></path></svg>`;
    default:
      return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path></svg>`;
  }
}

