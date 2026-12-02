/**
 * Aplicación Principal SPA — POS, Facturación y Contabilidad
 * Perla de Oriente — empresa individual
 */

import { INITIAL_PRODUCTS, CATEGORIES } from './catalog.js';
import {
  TAX_CONFIG,
  calculateInvoiceTotals,
  formatCurrency,
  generateVoucherNumber,
  generateDTEUUID,
  validateCustomerData,
  isValidDocumentNumber,
  isValidNrc,
  isValidNit,
  numberToWords,
  roundCurrency,
  statementHeading
} from './billing.js';
import {
  createOpeningEntry,
  createJournalEntry,
  createPurchaseJournalEntry,
  createExpenseJournalEntry,
  createReversalEntry,
  createReceivablePaymentEntry,
  createClosingEntry,
  calculateLedgerTotals,
  generateTAccounts,
  generateTrialBalance,
  generateIncomeStatement,
  generateBalanceSheet,
  generateF07Summary,
  monthPeriod,
  mergeJournalEntries,
  assertBalancedEntry,
  entriesForTrialBalance,
  createPayrollEntry,
  payrollLine,
  createAssetEntry,
  createDepreciationEntry,
  monthlyDepreciation,
  grossSalesCredits,
  createPaymentOnAccountEntry,
  createIvaSettlementEntry,
  createClosingSteps,
  createSalesCreditNoteEntry,
  createPurchaseCreditNoteEntry,
  generateClassIncomeStatement
} from './accounting.js';
import { api } from './api.js';

const STORAGE_KEYS = {
  PRODUCTS: 'perla_oriente_products_v1',
  SALES: 'perla_oriente_sales_v1',
  JOURNAL: 'perla_oriente_journal_v1',
  SEQUENCE_FAC: 'perla_oriente_seq_fac_v1',
  SEQUENCE_CCF: 'perla_oriente_seq_ccf_v1',
  SEQUENCE_YEAR: 'perla_oriente_seq_year_v1',
  PURCHASES: 'perla_oriente_purchases_v1',
  EXPENSES: 'perla_oriente_expenses_v1',
  CLOSED_PERIODS: 'perla_oriente_closed_periods_v1',
  EMPLOYEES: 'perla_oriente_employees_v1',
  ASSETS: 'perla_oriente_assets_v1',
  SALES_NOTES: 'perla_oriente_sales_notes_v1',
  PURCHASE_NOTES: 'perla_oriente_purchase_notes_v1'
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const sameId = (a, b) => String(a) === String(b);
const todayISO = () => new Date().toLocaleDateString('en-CA');

function closedPeriodRecords() {
  const fromJournal = state.journalEntries
    .filter(entry => entry.docType === 'CIERRE' && !entry.reversed && entry.periodStart && entry.periodEnd)
    .map(entry => ({ start: entry.periodStart, end: entry.periodEnd }));
  return [...state.closedPeriods, ...fromJournal];
}

function isMovementBlocked(dateValue) {
  const day = String(dateValue || todayISO()).slice(0, 10);
  return closedPeriodRecords().some(period => day >= period.start && day <= period.end);
}

function rememberClosedPeriod(period) {
  if (!period?.start || !period?.end) return;
  const exists = state.closedPeriods.some(item => item.start === period.start && item.end === period.end);
  if (exists) return;
  state.closedPeriods.push({ start: period.start, end: period.end });
  state.saveClosedPeriods();
}

function closeAlreadyRecorded() {
  return state.closedPeriods.length > 0
    || state.journalEntries.some(entry => entry.docType === 'CIERRE' && !entry.reversed);
}

function appendJournalEntry(entry) {
  assertBalancedEntry(entry);
  state.journalEntries.unshift(entry);
  state.saveJournal();
}

function isBlockingApiError(error) {
  return /período está cerrado|partida no cuadra|ya fue cerrado/i.test(String(error?.message || ''));
}

function consumerPriceIncludesIva() {
  return state.docType !== 'CCF';
}

class AppState {
  constructor() {
    this.activeTab = 'pos';
    this.activeReport = 'tAccounts';
    this.activeFiscal = 'purchases';
    this.selectedCategory = 'Todos';
    this.searchQuery = '';
    this.docType = 'FAC';
    this.applyRetention = false;
    this.paymentMethod = 'cash';
    this.cashReceived = 0;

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
    this.closedPeriods = this.loadClosedPeriods();
    this.employees = this.loadList(STORAGE_KEYS.EMPLOYEES);
    this.assets = this.loadList(STORAGE_KEYS.ASSETS);
    this.salesCreditNotes = this.loadList(STORAGE_KEYS.SALES_NOTES);
    this.purchaseCreditNotes = this.loadList(STORAGE_KEYS.PURCHASE_NOTES);

    const currentYear = new Date().getFullYear();
    const storedYear = Number(localStorage.getItem(STORAGE_KEYS.SEQUENCE_YEAR));
    if (storedYear !== currentYear) {
      this.seqFac = 1;
      this.seqCcf = 1;
      this.saveSequences();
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
      return {
        ...product,
        cost: Number(product.cost) || seed?.cost || roundCurrency(product.price * 0.65),
        image: product.image || seed?.image || ''
      };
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

  loadClosedPeriods() {
    try {
      const data = localStorage.getItem(STORAGE_KEYS.CLOSED_PERIODS);
      const parsed = data ? JSON.parse(data) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveClosedPeriods() {
    localStorage.setItem(STORAGE_KEYS.CLOSED_PERIODS, JSON.stringify(this.closedPeriods));
  }

  loadList(key) {
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  saveList(key, list) {
    localStorage.setItem(key, JSON.stringify(list));
  }

  saveSequences() {
    localStorage.setItem(STORAGE_KEYS.SEQUENCE_FAC, this.seqFac);
    localStorage.setItem(STORAGE_KEYS.SEQUENCE_CCF, this.seqCcf);
    localStorage.setItem(STORAGE_KEYS.SEQUENCE_YEAR, new Date().getFullYear());
  }

  nextEntryNumber() {
    if (this.journalEntries.length === 0) return 1;
    return Math.max(...this.journalEntries.map(e => Number(e.entryNumber) || 0)) + 1;
  }
}

const state = new AppState();

function setApiStatus(online) {
  const el = document.getElementById('api-status');
  if (!el) return;
  const dot = el.querySelector('span');
  const label = el.lastElementChild;

  if (online) {
    el.className = 'inline-flex items-center gap-1.5 text-moss bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-full text-[12px] font-medium hover:bg-emerald-100 transition-colors';
    if (dot) dot.className = 'w-2 h-2 rounded-full bg-moss';
    if (label) label.textContent = 'API SQL Server';
  } else {
    el.className = 'inline-flex items-center gap-1.5 text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full text-[12px] font-medium hover:bg-amber-100 transition-colors';
    if (dot) dot.className = 'w-2 h-2 rounded-full bg-clay';
    if (label) label.textContent = 'Modo local (Offline)';
  }
}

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

    let closures = [];
    try {
      closures = await api.getClosures();
    } catch {
      closures = [];
    }
    closures.forEach(closure => {
      rememberClosedPeriod({
        start: String(closure.FechaDesde || closure.fechaDesde || '').slice(0, 10),
        end: String(closure.FechaHasta || closure.fechaHasta || '').slice(0, 10)
      });
    });

    state.products = products;
    state.sales = sales;
    state.journalEntries = mergeJournalEntries(state.journalEntries, journalEntries, {
      purchases: state.purchases,
      expenses: state.expenses
    });
    state.saveProducts();
    state.saveSales();
    state.saveJournal();

    api.online = true;
    setApiStatus(true);
    renderAll();
    if (!silent) showToast('Sincronizado con SQL Server.', 'success');
    return true;
  } catch {
    api.online = false;
    setApiStatus(false);
    if (!silent) showToast('API no disponible; operando en modo local.', 'warning');
    return false;
  }
}

function renderClassBooks() {
  const payrollBody = document.getElementById('payroll-tbody');
  if (payrollBody) {
    payrollBody.innerHTML = state.employees.map(employee => {
      const line = payrollLine(employee.salary);
      return `<tr>
        <td class="py-2 px-3">${escapeHtml(employee.name)}</td>
        <td class="py-2 px-3 text-right font-mono">${formatCurrency(line.gross)}</td>
        <td class="py-2 px-3 text-right font-mono">${formatCurrency(line.isssLabor)}</td>
        <td class="py-2 px-3 text-right font-mono">${formatCurrency(line.afpLabor)}</td>
        <td class="py-2 px-3 text-right font-mono">${formatCurrency(line.net)}</td>
        <td class="py-2 px-3 text-right font-mono">${formatCurrency(roundCurrency(line.isssPatron + line.afpPatron))}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="6" class="py-8 text-center text-ink/50 text-xs">Sin empleados.</td></tr>';
  }
  const assetBody = document.getElementById('asset-tbody');
  if (assetBody) {
    assetBody.innerHTML = state.assets.map(asset => `<tr>
      <td class="py-2 px-3">${escapeHtml(asset.name)}</td>
      <td class="py-2 px-3">${asset.kind === 'transporte' ? 'Equipo de transporte' : 'Mobiliario'}</td>
      <td class="py-2 px-3 text-right font-mono">${formatCurrency(asset.cost)}</td>
      <td class="py-2 px-3 text-right font-mono">${formatCurrency(monthlyDepreciation(asset))}</td>
      <td class="py-2 px-3 text-right font-mono">${formatCurrency(asset.accumulated || 0)}</td>
    </tr>`).join('') || '<tr><td colspan="5" class="py-8 text-center text-ink/50 text-xs">Sin activos fijos.</td></tr>';
  }
  const preview = document.getElementById('adjustment-preview');
  if (preview) {
    const gross = grossSalesCredits(state.journalEntries);
    preview.textContent = `Ingresos brutos ${formatCurrency(gross)}. Pago a cuenta 1.75%: ${formatCurrency(roundCurrency(gross * TAX_CONFIG.PAGO_A_CUENTA_RATE))}.`;
  }
  const saleSelect = document.getElementById('nc-sale');
  if (saleSelect) {
    const options = state.sales.filter(sale => !sale.creditNoted);
    saleSelect.innerHTML = options.map(sale => `<option value="${escapeHtml(sale.id)}">${escapeHtml(sale.voucherNumber)} · ${formatCurrency(sale.totals?.totalPagar || 0)}</option>`).join('') || '<option value="">Sin ventas</option>';
  }
  const purchaseSelect = document.getElementById('nc-purchase');
  if (purchaseSelect) {
    const options = state.purchases.filter(purchase => !purchase.voided && !purchase.creditNoted);
    purchaseSelect.innerHTML = options.map(purchase => `<option value="${escapeHtml(purchase.id)}">${escapeHtml(purchase.docNumber)} · ${escapeHtml(purchase.supplier)}</option>`).join('') || '<option value="">Sin compras</option>';
  }
}

function postClassEntry(factory) {
  if (isMovementBlocked(todayISO())) {
    showToast('El período está cerrado. No se puede registrar con fecha de hoy.', 'error');
    return null;
  }
  try {
    const entry = factory();
    if (!entry || !entry.rows.length) {
      showToast('No hay saldo para esta partida.', 'info');
      return null;
    }
    appendJournalEntry(entry);
    return entry;
  } catch (error) {
    showToast(error.message, 'error');
    return null;
  }
}

function initClassBooks() {
  document.getElementById('btn-add-employee')?.addEventListener('click', () => {
    const name = document.getElementById('payroll-name')?.value.trim() || '';
    const salary = Number(document.getElementById('payroll-salary')?.value);
    if (!name || !(salary > 0)) return showToast('Ingresa el nombre y un salario mayor a cero.', 'warning');
    state.employees.push({ id: `emp-${Date.now()}`, name, salary: roundCurrency(salary) });
    state.saveList(STORAGE_KEYS.EMPLOYEES, state.employees);
    renderAll();
  });

  document.getElementById('btn-post-payroll')?.addEventListener('click', () => {
    if (!state.employees.length) return showToast('Agrega al menos un empleado.', 'warning');
    if (state.journalEntries.some(entry => entry.source === 'planilla')) return showToast('La planilla ya fue asentada.', 'warning');
    if (postClassEntry(() => createPayrollEntry(state.employees, state.nextEntryNumber(), todayISO()))) {
      renderAll();
      showToast('Partida de planilla registrada. Debe igual a haber.', 'success');
    }
  });

  document.getElementById('btn-add-asset')?.addEventListener('click', () => {
    const asset = {
      id: `activo-${Date.now()}`,
      name: document.getElementById('asset-name')?.value.trim() || '',
      kind: document.getElementById('asset-kind')?.value || 'mobiliario',
      cost: roundCurrency(Number(document.getElementById('asset-cost')?.value) || 0),
      date: document.getElementById('asset-date')?.value || todayISO(),
      usefulLifeYears: Number(document.getElementById('asset-life')?.value) || 0,
      accumulated: 0,
      paymentMethod: 'cash'
    };
    if (!asset.name || asset.cost <= 0 || asset.usefulLifeYears <= 0) {
      return showToast('Completa nombre, costo y vida útil.', 'warning');
    }
    if (isMovementBlocked(asset.date)) return showToast('Esa fecha está en un período cerrado.', 'error');
    if (!postClassEntry(() => createAssetEntry(asset, state.nextEntryNumber()))) return;
    state.assets.push(asset);
    state.saveList(STORAGE_KEYS.ASSETS, state.assets);
    renderAll();
    showToast('Activo registrado con su partida de alta.', 'success');
  });

  document.getElementById('btn-post-depreciation')?.addEventListener('click', () => {
    if (!state.assets.length) return showToast('Registra un activo antes de depreciar.', 'warning');
    if (state.journalEntries.some(entry => entry.source === 'ajuste-depreciacion')) return showToast('La depreciación del período ya fue asentada.', 'warning');
    const entry = postClassEntry(() => createDepreciationEntry(state.assets, state.nextEntryNumber(), todayISO()));
    if (!entry) return;
    state.assets.forEach(asset => {
      asset.accumulated = roundCurrency((Number(asset.accumulated) || 0) + monthlyDepreciation(asset));
    });
    state.saveList(STORAGE_KEYS.ASSETS, state.assets);
    renderAll();
    showToast('Ajuste de depreciación registrado.', 'success');
  });

  document.getElementById('btn-post-payment-account')?.addEventListener('click', () => {
    if (state.journalEntries.some(entry => entry.source === 'ajuste-pago-cuenta')) return showToast('El pago a cuenta ya fue asentado.', 'warning');
    const gross = grossSalesCredits(state.journalEntries);
    if (gross <= 0) return showToast('No hay ingresos brutos en el período.', 'warning');
    if (postClassEntry(() => createPaymentOnAccountEntry(gross, state.nextEntryNumber(), todayISO()))) {
      renderAll();
      showToast('Ajuste de pago a cuenta registrado.', 'success');
    }
  });

  document.getElementById('btn-post-iva')?.addEventListener('click', () => {
    if (state.journalEntries.some(entry => entry.source === 'ajuste-iva')) return showToast('La liquidación de IVA ya fue asentada.', 'warning');
    const period = monthPeriod(todayISO());
    if (postClassEntry(() => createIvaSettlementEntry(state.journalEntries, state.nextEntryNumber(), period))) {
      renderAll();
      showToast('Ajuste de liquidación de IVA registrado.', 'success');
    }
  });

  document.getElementById('btn-nc-sale')?.addEventListener('click', () => {
    const sale = state.sales.find(item => item.id === document.getElementById('nc-sale')?.value);
    const docNumber = document.getElementById('nc-sale-doc')?.value.trim() || '';
    if (!sale || sale.creditNoted) return showToast('Selecciona una venta sin nota de crédito.', 'warning');
    if (!isValidDocumentNumber(docNumber)) return showToast('El número de la nota no es válido.', 'warning');
    const cost = roundCurrency((sale.items || []).reduce((sum, item) => sum + (Number(item.cost) || 0) * (Number(item.quantity) || 0), 0));
    const note = {
      id: `ncv-${Date.now()}`,
      date: todayISO(),
      docNumber,
      docType: sale.docType,
      customer: sale.customer?.businessName || sale.customer?.name || 'Consumidor final',
      nrc: sale.customer?.nrc || '',
      paymentMethod: sale.paymentMethod,
      base: sale.totals?.baseGravada || 0,
      iva: sale.totals?.ivaDebito || 0,
      total: sale.totals?.totalPagar || 0,
      cost,
      relatedDocument: sale.voucherNumber
    };
    if (!postClassEntry(() => createSalesCreditNoteEntry(note, state.nextEntryNumber()))) return;
    (sale.items || []).forEach(item => {
      const product = state.products.find(row => sameId(row.id, item.id));
      if (product) product.stock += Number(item.quantity) || 0;
    });
    sale.creditNoted = true;
    state.salesCreditNotes.push(note);
    state.saveProducts();
    state.saveSales();
    state.saveList(STORAGE_KEYS.SALES_NOTES, state.salesCreditNotes);
    renderAll();
    showToast('Nota de crédito de venta registrada. Repone inventario y baja el débito fiscal.', 'success');
  });

  document.getElementById('btn-nc-purchase')?.addEventListener('click', () => {
    const purchase = state.purchases.find(item => item.id === document.getElementById('nc-purchase')?.value);
    const docNumber = document.getElementById('nc-purchase-doc')?.value.trim() || '';
    if (!purchase || purchase.voided || purchase.creditNoted) return showToast('Selecciona una compra vigente.', 'warning');
    if (!isValidDocumentNumber(docNumber)) return showToast('El número de la nota no es válido.', 'warning');
    const note = {
      id: `ncc-${Date.now()}`,
      date: todayISO(),
      docNumber,
      supplier: purchase.supplier,
      nrc: purchase.nrc,
      paymentMethod: purchase.paymentMethod,
      base: purchase.baseGravada,
      iva: purchase.ivaCredito,
      total: purchase.total,
      relatedDocument: purchase.docNumber
    };
    if (!postClassEntry(() => createPurchaseCreditNoteEntry(note, state.nextEntryNumber()))) return;
    if (purchase.restockProductId) {
      const product = state.products.find(row => sameId(row.id, purchase.restockProductId));
      if (product) product.stock = Math.max(0, (Number(product.stock) || 0) - (Number(purchase.restockQuantity) || 0));
      state.saveProducts();
    }
    purchase.creditNoted = true;
    state.purchaseCreditNotes.push(note);
    state.savePurchases();
    state.saveList(STORAGE_KEYS.PURCHASE_NOTES, state.purchaseCreditNotes);
    renderAll();
    showToast('Nota de crédito de compra registrada. Baja inventario y crédito fiscal.', 'success');
  });
}

// --- INICIALIZACIÓN ---
document.addEventListener('DOMContentLoaded', async () => {
  initLiveClock();
  initNavigation();
  initDelegatedActions();
  initKeyboardShortcuts();
  initReportTabs();
  initFiscalTabs();
  initClassBooks();
  const companyLine = document.getElementById('company-fiscal-id');
  if (companyLine) companyLine.textContent = `NIT ${TAX_CONFIG.COMPANY.nit} · NRC ${TAX_CONFIG.COMPANY.nrc}`;
  initManualEntryForms();
  initReportGenerator();
  initAccountingCycleModals();
  initRestockModal();
  initNewProductModal();
  initSearchAndFilters();
  initCustomerForm();
  initModalEvents();

  const apiBtn = document.getElementById('api-status');
  if (apiBtn) {
    apiBtn.addEventListener('click', () => syncFromApi({ silent: false }));
  }

  const connected = await syncFromApi({ silent: true });
  renderAll();
  if (!connected && api.enabled) {
    showToast('Sin conexión al servidor: POS en modo demostración local.', 'warning');
  }
});

function initLiveClock() {
  const clockEl = document.getElementById('live-clock');
  const update = () => {
    if (clockEl) {
      clockEl.textContent = new Date().toLocaleTimeString('es-SV', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true
      });
    }
  };
  update();
  setInterval(update, 1000);
}

function initKeyboardShortcuts() {
  document.addEventListener('keydown', e => {
    if (e.key === 'F2') {
      e.preventDefault();
      if (state.activeTab !== 'pos') switchTab('pos');
      document.getElementById('pos-search-input')?.focus();
    } else if (e.key === 'Escape') {
      closeVoucherModal();
      document.getElementById('new-product-modal')?.classList.add('hidden');
      document.getElementById('opening-modal')?.classList.add('hidden');
      const restockModal = document.getElementById('restock-modal');
      if (restockModal && !restockModal.classList.contains('hidden')) {
        restockModal.classList.add('hidden');
        state.pendingRestockId = null;
      }
    }
  });
}

function initDelegatedActions() {
  document.addEventListener('click', e => {
    const target = e.target.closest('[data-action]');
    if (!target) return;

    const action = target.getAttribute('data-action');
    const id = target.getAttribute('data-id');

    switch (action) {
      case 'add-to-cart':
        addToCart(id);
        break;
      case 'cart-inc':
        updateCartQty(id, 1);
        break;
      case 'cart-dec':
        updateCartQty(id, -1);
        break;
      case 'cart-remove':
        removeFromCart(id);
        break;
      case 'view-voucher':
        viewSaleVoucher(id);
        break;
      case 'collect-credit':
        collectCreditSale(id);
        break;
      case 'open-restock':
        openRestockModal(id);
        break;
      case 'void-purchase':
        voidPurchase(id);
        break;
      case 'void-expense':
        voidExpense(id);
        break;
    }
  });
}

function initNavigation() {
  document.querySelectorAll('[data-nav-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      switchTab(btn.getAttribute('data-nav-tab'));
    });
  });
}

export function switchTab(tabName) {
  state.activeTab = tabName;

  document.querySelectorAll('[data-nav-tab]').forEach(btn => {
    const isCurrent = btn.getAttribute('data-nav-tab') === tabName;
    btn.className = isCurrent
      ? 'app-nav-active w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-left bg-ink text-white'
      : 'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-slate-600 hover:bg-white hover:text-ink text-left';
  });

  ['pos', 'accounting', 'reports', 'fiscal', 'sales', 'inventory'].forEach(sec => {
    const el = document.getElementById(`view-${sec}`);
    if (el) el.classList.toggle('hidden', sec !== tabName);
  });

  if (tabName === 'pos') renderPosCatalog();
  if (tabName === 'accounting') renderAccountingView();
  if (tabName === 'reports') renderReportsView();
  if (tabName === 'fiscal') renderFiscalView();
  if (tabName === 'sales') renderSalesView();
  if (tabName === 'inventory') renderInventoryView();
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
        panel.classList.toggle('hidden', panel.getAttribute('data-report-panel') !== state.activeReport);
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
        panel.classList.toggle('hidden', panel.getAttribute('data-fiscal-panel') !== state.activeFiscal);
      });
    });
  });
}

function setupCalculatedTax(baseId, ivaId, totalId, { lockIva = false } = {}) {
  const baseEl = document.getElementById(baseId);
  const ivaEl = document.getElementById(ivaId);
  const totalEl = document.getElementById(totalId);
  if (!baseEl || !ivaEl || !totalEl) return;

  const refresh = () => {
    const base = roundCurrency(Number(baseEl.value) || 0);
    const iva = roundCurrency(base * TAX_CONFIG.IVA_RATE);
    ivaEl.value = base > 0 ? iva.toFixed(2) : '';
    totalEl.value = base > 0 ? roundCurrency(base + iva).toFixed(2) : '';
  };

  if (lockIva) ivaEl.readOnly = true;
  baseEl.addEventListener('input', refresh);
  if (!lockIva) {
    ivaEl.addEventListener('input', () => {
      const base = Number(baseEl.value) || 0;
      const iva = Number(ivaEl.value) || 0;
      totalEl.value = roundCurrency(base + iva).toFixed(2);
    });
  }
}

function purchaseIdentityError(docNumber, nrc, nit) {
  if (!isValidDocumentNumber(docNumber)) {
    return 'El número de documento es obligatorio y debe tener un formato válido (ej. 001-021-45).';
  }
  if (!isValidNrc(nrc)) {
    return 'El NRC es obligatorio y debe tener de 1 a 8 dígitos.';
  }
  if (!isValidNit(nit)) {
    return 'El NIT o DUI es obligatorio. El NIT tiene 14 dígitos y el DUI 9 con verificador válido.';
  }
  return '';
}

function initManualEntryForms() {
  const pDate = document.getElementById('purchase-date');
  const eDate = document.getElementById('expense-date');
  if (pDate && !pDate.value) pDate.value = todayISO();
  if (eDate && !eDate.value) eDate.value = todayISO();

  setupCalculatedTax('purchase-base', 'purchase-iva', 'purchase-total', { lockIva: true });
  setupCalculatedTax('expense-base', 'expense-iva', 'expense-total');

  const addPurchaseBtn = document.getElementById('btn-add-purchase');
  if (addPurchaseBtn) {
    addPurchaseBtn.addEventListener('click', () => {
      const get = id => document.getElementById(id);
      const supplier = get('purchase-supplier')?.value.trim() || '';
      const base = roundCurrency(Number(get('purchase-base')?.value) || 0);
      const iva = roundCurrency(base * TAX_CONFIG.IVA_RATE);
      const paymentMethod = get('purchase-payment')?.value || 'cash';
      const date = get('purchase-date')?.value || todayISO();
      const docNumber = get('purchase-docnumber')?.value.trim() || '';
      const nrc = get('purchase-nrc')?.value.trim() || '';
      const nit = get('purchase-nit')?.value.trim() || '';

      if (isMovementBlocked(date)) {
        return showToast('Esa fecha pertenece a un período cerrado. La compra no se registró.', 'error');
      }
      if (!supplier) return showToast('Ingresa el nombre del proveedor.', 'warning');
      const identityError = purchaseIdentityError(docNumber, nrc, nit);
      if (identityError) return showToast(identityError, 'warning');
      if (base <= 0) return showToast('La base gravada debe ser mayor a 0.', 'warning');

      const purchase = {
        id: `compra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date,
        supplier,
        docType: get('purchase-doctype')?.value || 'CCF',
        paymentMethod,
        docNumber,
        nrc: nrc.replace(/\D/g, ''),
        nit: nit.replace(/\D/g, ''),
        baseGravada: base,
        ivaCredito: iva,
        total: roundCurrency(base + iva),
        voided: false
      };

      try {
        const entry = createPurchaseJournalEntry(purchase, state.nextEntryNumber());
        purchase.journalEntryId = entry.id;
        state.purchases.unshift(purchase);
        state.savePurchases();
        appendJournalEntry(entry);
      } catch (error) {
        state.purchases = state.purchases.filter(item => item.id !== purchase.id);
        state.savePurchases();
        return showToast(error.message, 'error');
      }

      get('purchase-supplier').value = '';
      get('purchase-docnumber').value = '';
      get('purchase-nrc').value = '';
      get('purchase-nit').value = '';
      get('purchase-base').value = '';
      get('purchase-iva').value = '';
      get('purchase-total').value = '';

      renderAll();
      showToast('Compra registrada y asentada en Libro Diario.', 'success');
    });
  }

  const addExpenseBtn = document.getElementById('btn-add-expense');
  if (addExpenseBtn) {
    addExpenseBtn.addEventListener('click', () => {
      const get = id => document.getElementById(id);
      const description = get('expense-description')?.value.trim() || '';
      const base = Number(get('expense-base')?.value) || 0;
      const iva = Number(get('expense-iva')?.value) || 0;
      const applyIsr = Boolean(get('expense-isr-switch')?.checked);
      const isrRetention = applyIsr ? roundCurrency(base * 0.10) : 0;

      const date = get('expense-date')?.value || todayISO();
      if (isMovementBlocked(date)) {
        return showToast('Esa fecha pertenece a un período cerrado. El gasto no se registró.', 'error');
      }
      if (!description) return showToast('Describe el gasto.', 'warning');
      if (base <= 0) return showToast('La base gravada debe ser mayor a 0.', 'warning');

      const expense = {
        id: `gasto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date,
        category: get('expense-category')?.value || 'Administración',
        paymentMethod: get('expense-payment')?.value || 'cash',
        description,
        provider: get('expense-provider')?.value.trim() || '',
        baseGravada: roundCurrency(base),
        ivaCredito: roundCurrency(iva),
        isrRetention,
        total: roundCurrency(base + iva),
        voided: false
      };

      try {
        const entry = createExpenseJournalEntry(expense, state.nextEntryNumber());
        expense.journalEntryId = entry.id;
        state.expenses.unshift(expense);
        state.saveExpenses();
        appendJournalEntry(entry);
      } catch (error) {
        state.expenses = state.expenses.filter(item => item.id !== expense.id);
        state.saveExpenses();
        return showToast(error.message, 'error');
      }

      get('expense-description').value = '';
      get('expense-provider').value = '';
      get('expense-base').value = '';
      get('expense-iva').value = '';
      get('expense-total').value = '';
      if (get('expense-isr-switch')) get('expense-isr-switch').checked = false;

      renderAll();
      showToast('Gasto registrado y asentado en Libro Diario.', 'success');
    });
  }
}

function initAccountingCycleModals() {
  const modal = document.getElementById('opening-modal');
  const openBtn = document.getElementById('btn-open-opening');
  const cancelBtn = document.getElementById('btn-opening-cancel');
  const form = document.getElementById('opening-form');
  const invPreview = document.getElementById('opening-inv-preview');
  const closingBtn = document.getElementById('btn-run-closing');

  if (openBtn && modal) {
    openBtn.addEventListener('click', () => {
      const invTotal = roundCurrency(
        state.products.reduce((sum, p) => sum + (Number(p.cost) || 0) * (Number(p.stock) || 0), 0)
      );
      if (invPreview) invPreview.textContent = formatCurrency(invTotal);
      modal.classList.remove('hidden');
    });
  }

  cancelBtn?.addEventListener('click', () => modal?.classList.add('hidden'));
  modal?.addEventListener('click', e => {
    if (e.target === modal) modal.classList.add('hidden');
  });

  form?.addEventListener('submit', e => {
    e.preventDefault();
    const date = todayISO();
    if (isMovementBlocked(date)) {
      return showToast('El período está cerrado. No se puede registrar la apertura en esa fecha.', 'error');
    }
    if (state.journalEntries.some(entry => entry.docType === 'APERTURA')) {
      return showToast('Ya existe un asiento de apertura registrado.', 'warning');
    }
    const cashAmount = Number(document.getElementById('opening-cash')?.value) || 0;
    const bankAmount = Number(document.getElementById('opening-bank')?.value) || 0;
    try {
      const openingEntry = createOpeningEntry({
        cashAmount,
        bankAmount,
        products: state.products,
        entryNumber: state.nextEntryNumber(),
        date
      });
      appendJournalEntry(openingEntry);
    } catch (error) {
      return showToast(error.message, 'error');
    }
    modal.classList.add('hidden');
    renderAll();
    showToast('Asiento de apertura registrado en Libro Diario.', 'success');
  });

  closingBtn?.addEventListener('click', async () => {
    if (closeAlreadyRecorded()) {
      return showToast('El período ya fue cerrado. El cierre se registra una sola vez.', 'warning');
    }
    if (state.journalEntries.length === 0) {
      return showToast('No hay movimientos contables para cerrar.', 'warning');
    }
    const period = monthPeriod(todayISO());
    if (!period) return showToast('No se pudo determinar el período a cerrar.', 'error');
    if (!confirm(`¿Cerrar ${period.start} a ${period.end} y liquidar el IVA? No se podrá repetir el cierre.`)) return;

    let closingEntries;
    try {
      closingEntries = createClosingSteps(state.journalEntries, state.nextEntryNumber(), period);
    } catch (error) {
      return showToast(error.message, 'error');
    }
    if (!closingEntries.length) {
      return showToast('Las cuentas de resultado e IVA ya están saldadas.', 'info');
    }

    if (api.enabled && api.online) {
      try {
        await api.closePeriod({ fechaDesde: period.start, fechaHasta: period.end });
      } catch (error) {
        return showToast(error.message || 'No se pudo cerrar el período en SQL.', 'error');
      }
    }

    rememberClosedPeriod(period);
    closingEntries.forEach(entry => appendJournalEntry(entry));
    renderAll();
    showToast('Cierre por pasos registrado: IVA, pérdidas y ganancias, y utilidad del ejercicio.', 'success');
  });
}

function initReportGenerator() {
  const btn = document.getElementById('btn-generate-report');
  if (!btn) return;
  btn.addEventListener('click', () => {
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

  const refreshPreview = () => {
    const product = state.products.find(item => sameId(item.id, state.pendingRestockId));
    const quantity = Number(input.value);
    const preview = document.getElementById('restock-preview');
    if (!preview) return;
    if (!product || !Number.isInteger(quantity) || quantity <= 0) {
      preview.textContent = 'La compra se calcula al costo, con IVA del 13%.';
      return;
    }
    const base = roundCurrency((Number(product.cost) || 0) * quantity);
    const iva = roundCurrency(base * TAX_CONFIG.IVA_RATE);
    preview.textContent = `Base ${formatCurrency(base)} · IVA ${formatCurrency(iva)} · Total ${formatCurrency(roundCurrency(base + iva))}`;
  };
  input.addEventListener('input', refreshPreview);

  confirmBtn.addEventListener('click', async () => {
    const product = state.products.find(item => sameId(item.id, state.pendingRestockId));
    const quantity = Number(input.value);
    const supplier = document.getElementById('restock-supplier')?.value.trim() || '';
    const docNumber = document.getElementById('restock-docnumber')?.value.trim() || '';
    const nrc = document.getElementById('restock-nrc')?.value.trim() || '';
    const nit = document.getElementById('restock-nit')?.value.trim() || '';

    if (!product) return close();
    if (isMovementBlocked(todayISO())) {
      return showToast('El período está cerrado. No se puede reponer inventario con fecha de hoy.', 'error');
    }
    if (!Number.isInteger(quantity) || quantity <= 0) {
      return showToast('Ingresa una cantidad entera mayor a 0.', 'warning');
    }
    if (!supplier) return showToast('Ingresa el proveedor de la reposición.', 'warning');
    const identityError = purchaseIdentityError(docNumber, nrc, nit);
    if (identityError) return showToast(identityError, 'warning');
    const unitCost = roundCurrency(Number(product.cost) || 0);
    if (unitCost <= 0) return showToast('El producto no tiene costo. No se puede asentar la compra.', 'warning');

    const base = roundCurrency(unitCost * quantity);
    const iva = roundCurrency(base * TAX_CONFIG.IVA_RATE);
    const purchase = {
      id: `compra-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: todayISO(),
      supplier,
      docType: 'CCF',
      paymentMethod: 'cash',
      docNumber,
      nrc: nrc.replace(/\D/g, ''),
      nit: nit.replace(/\D/g, ''),
      baseGravada: base,
      ivaCredito: iva,
      total: roundCurrency(base + iva),
      voided: false,
      restockProductId: product.id,
      restockQuantity: quantity
    };

    confirmBtn.disabled = true;
    try {
      const entry = createPurchaseJournalEntry(
        { ...purchase, source: 'reabastecimiento' },
        state.nextEntryNumber()
      );
      purchase.journalEntryId = entry.id;

      let stockAppliedByApi = false;
      if (api.enabled && api.online && Number(product.productoId) > 0) {
        await api.restockProduct(product.productoId, quantity);
        stockAppliedByApi = true;
      }
      if (!stockAppliedByApi) {
        product.stock += quantity;
        state.saveProducts();
      }
      state.purchases.unshift(purchase);
      state.savePurchases();
      appendJournalEntry(entry);
      if (stockAppliedByApi) {
        const synced = await syncFromApi({ silent: true });
        if (!synced) {
          product.stock += quantity;
          state.saveProducts();
        }
      }
      close();
      renderAll();
      showToast(`Reposición asentada: ${quantity} unidades y compra ${docNumber}.`, 'success');
    } catch (error) {
      if (isBlockingApiError(error)) {
        showToast(error.message, 'error');
      } else {
        showToast(error.message || 'No se pudo registrar la reposición.', 'error');
      }
    } finally {
      confirmBtn.disabled = false;
    }
  });
}

function initNewProductModal() {
  const modal = document.getElementById('new-product-modal');
  const openBtn = document.getElementById('btn-open-new-product');
  const cancelBtn = document.getElementById('btn-new-product-cancel');
  const form = document.getElementById('new-product-form');
  if (!modal || !openBtn || !cancelBtn || !form) return;

  const close = () => {
    modal.classList.add('hidden');
    form.reset();
  };

  openBtn.addEventListener('click', () => {
    modal.classList.remove('hidden');
    document.getElementById('prod-code')?.focus();
  });

  cancelBtn.addEventListener('click', close);
  modal.addEventListener('click', e => {
    if (e.target === modal) close();
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();

    const code = document.getElementById('prod-code').value.trim().toUpperCase();
    const category = document.getElementById('prod-category').value;
    const name = document.getElementById('prod-name').value.trim();
    const description = document.getElementById('prod-description').value.trim() || 'Artículo comercial';
    const cost = roundCurrency(Number(document.getElementById('prod-cost').value) || 0);
    const price = roundCurrency(Number(document.getElementById('prod-price').value) || 0);
    const stock = parseInt(document.getElementById('prod-stock').value, 10) || 0;
    const warranty = document.getElementById('prod-warranty').value.trim() || '1 año de garantía';
    const image = document.getElementById('prod-image').value.trim();

    if (!code || !name || price <= 0 || cost <= 0) {
      return showToast('Completa código, nombre, costo y precio mayores a 0.', 'warning');
    }

    if (state.products.some(p => p.code.toUpperCase() === code)) {
      return showToast(`Ya existe un producto con el código "${code}".`, 'error');
    }

    const iconByCat = {
      'Muebles': 'sofa',
      'Línea Blanca': 'fridge',
      'Tecnología': 'tv'
    };

    let newProduct = {
      id: `prod-${Date.now()}`,
      code,
      name,
      description,
      category,
      cost,
      price,
      stock,
      icon: iconByCat[category] || 'box',
      image,
      warranty
    };

    if (api.enabled && api.online && typeof api.createProduct === 'function') {
      try {
        newProduct = await api.createProduct({
          codigo: code,
          nombre: name,
          descripcion: description,
          categoria: category,
          costoUnitario: cost,
          precioBase: price,
          stock,
          garantia: warranty,
          imagenUrl: image
        });
      } catch {
        showToast('Guardado en este navegador.', 'warning');
      }
    }

    state.products.unshift(newProduct);
    state.saveProducts();
    close();
    renderInventoryView();
    renderPosCatalog();
    showToast(`Producto "${name}" agregado al catálogo.`, 'success');
  });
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
        type="button"
        class="category-pill px-3 py-1.5 rounded-full text-xs font-medium shrink-0 ${
          state.selectedCategory === cat
            ? 'bg-ink text-white border border-ink'
            : 'bg-white text-slate-600 border border-line hover:text-ink'
        }"
        data-category="${escapeHtml(cat)}"
      >
        ${escapeHtml(cat)}
      </button>
    `).join('');

    categoryContainer.addEventListener('click', e => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      state.selectedCategory = btn.getAttribute('data-category');

      document.querySelectorAll('.category-pill').forEach(b => {
        const isCurrent = b.getAttribute('data-category') === state.selectedCategory;
        b.className = isCurrent
          ? 'category-pill px-3 py-1.5 rounded-full text-xs font-medium shrink-0 bg-ink text-white border border-ink'
          : 'category-pill px-3 py-1.5 rounded-full text-xs font-medium shrink-0 bg-white text-slate-600 border border-line hover:text-ink';
      });

      renderPosCatalog();
    });
  }
}

function updateDocTypeUI() {
  const docTypeFac = document.getElementById('doctype-fac');
  const docTypeCcf = document.getElementById('doctype-ccf');
  const ccfFields = document.getElementById('ccf-fields');
  const facFields = document.getElementById('fac-fields');
  const retentionSwitch = document.getElementById('retention-switch');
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
    if (docTypeCcf) docTypeCcf.className = 'py-1.5 px-1.5 rounded-md text-center bg-white text-ink border border-line';
    if (docTypeFac) docTypeFac.className = 'py-1.5 px-1.5 rounded-md text-center text-ink/55 hover:text-ink';
    ccfFields?.classList.remove('hidden');
    facFields?.classList.add('hidden');
  } else {
    if (docTypeFac) docTypeFac.className = 'py-1.5 px-1.5 rounded-md text-center bg-white text-ink border border-line';
    if (docTypeCcf) docTypeCcf.className = 'py-1.5 px-1.5 rounded-md text-center text-ink/55 hover:text-ink';
    facFields?.classList.remove('hidden');
    ccfFields?.classList.add('hidden');
  }
  renderPosCatalog();
  renderCart();
}

function initCustomerForm() {
  document.getElementById('doctype-fac')?.addEventListener('click', () => {
    state.docType = 'FAC';
    updateDocTypeUI();
  });

  document.getElementById('doctype-ccf')?.addEventListener('click', () => {
    state.docType = 'CCF';
    updateDocTypeUI();
  });

  const retentionSwitch = document.getElementById('retention-switch');
  if (retentionSwitch) {
    retentionSwitch.addEventListener('change', e => {
      state.applyRetention = e.target.checked;
      renderCartTotals();
    });
  }

  const paymentSelect = document.getElementById('payment-method');
  const cashRow = document.getElementById('cash-tendered-row');
  if (paymentSelect) {
    state.paymentMethod = paymentSelect.value;
    paymentSelect.addEventListener('change', e => {
      state.paymentMethod = e.target.value;
      if (cashRow) {
        cashRow.classList.toggle('hidden', state.paymentMethod !== 'cash');
      }
      renderCartTotals();
    });
  }

  const cashReceivedInput = document.getElementById('cash-received');
  if (cashReceivedInput) {
    cashReceivedInput.addEventListener('input', e => {
      state.cashReceived = Number(e.target.value) || 0;
      renderCartTotals();
    });
  }

  const bindInput = (id, prop) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', e => {
        state.customer[prop] = e.target.value;
      });
    }
  };

  bindInput('cust-fac-name', 'name');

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

  document.getElementById('btn-clear-cart')?.addEventListener('click', () => {
    if (state.cart.length === 0) return;
    if (confirm('¿Deseas vaciar el carrito actual?')) {
      state.cart = [];
      state.cashReceived = 0;
      const cashEl = document.getElementById('cash-received');
      if (cashEl) cashEl.value = '';
      renderCart();
      renderPosCatalog();
      showToast('Carrito vaciado', 'info');
    }
  });

  document.getElementById('btn-checkout')?.addEventListener('click', () => processCheckout());
}

function initModalEvents() {
  document.getElementById('btn-close-modal')?.addEventListener('click', closeVoucherModal);
  document.getElementById('btn-print-voucher')?.addEventListener('click', () => window.print());
  document.getElementById('voucher-modal')?.addEventListener('click', e => {
    if (e.target.id === 'voucher-modal') closeVoucherModal();
  });
}

function renderAll() {
  renderPosCatalog();
  renderCart();
  renderAccountingView();
  renderReportsView();
  renderFiscalView();
  renderClassBooks();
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
        <p class="font-medium text-ink/70">No encontramos ese producto</p>
        <p class="text-xs text-ink/50 mt-1">Prueba con otro nombre o categoría.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(p => {
    const inCart = state.cart.find(item => sameId(item.id, p.id));
    const availableStock = p.stock - (inCart ? inCart.quantity : 0);
    const isOutOfStock = availableStock <= 0;
    const priceWithIva = consumerPriceIncludesIva()
      ? p.price
      : p.price * (1 + TAX_CONFIG.IVA_RATE);
    const priceCaption = consumerPriceIncludesIva() ? 'IVA incluido' : 'Con IVA';
    const photo = p.image || INITIAL_PRODUCTS.find(item => item.code === p.code)?.image || '';

    return `
      <article class="app-card bg-white rounded-2xl border border-line overflow-hidden flex flex-col ${
        isOutOfStock ? 'opacity-60' : ''
      }">
        <div class="relative h-36 m-2.5 rounded-xl bg-brand-pearl overflow-hidden">
          <div class="absolute inset-0 flex items-center justify-center text-ink">${getProductIcon(p.icon)}</div>
          ${photo
            ? `<img src="${escapeHtml(photo)}" alt="${escapeHtml(p.name)}" class="absolute inset-0 h-full w-full object-cover" onerror="this.remove()">`
            : ''}
          <span class="absolute top-2 right-2 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/95 border border-line text-ink">
            ${isOutOfStock ? 'Agotado' : `${availableStock} disp.`}
          </span>
        </div>

        <div class="px-3.5 pb-3.5 flex-1 flex flex-col">
          <p class="font-mono text-[10px] tracking-[0.08em] uppercase text-slate-500">${escapeHtml(p.code)}</p>
          <h3 class="text-[15px] font-semibold text-ink line-clamp-2 leading-snug tracking-tight mt-1" title="${escapeHtml(p.name)}">${escapeHtml(p.name)}</h3>
          <p class="text-[12px] text-slate-600 mt-1 line-clamp-2">${escapeHtml(p.description)}</p>
          <div class="mt-auto pt-3 flex items-end justify-between gap-2">
            <div>
              <p class="text-[11px] text-slate-500">${priceCaption}</p>
              <p class="text-[20px] font-semibold tracking-tight text-ink app-num leading-none">${formatCurrency(priceWithIva)}</p>
            </div>
            <button
              type="button"
              data-action="add-to-cart"
              data-id="${escapeHtml(p.id)}"
              class="shrink-0 py-1.5 px-3 rounded-full text-[12px] font-medium border border-line bg-white hover:bg-paper transition-colors ${
                isOutOfStock ? 'text-ink/30 cursor-not-allowed' : 'text-ink'
              }"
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

function addToCart(productId) {
  const product = state.products.find(p => sameId(p.id, productId));
  if (!product) return;

  const existing = state.cart.find(item => sameId(item.id, productId));
  if (existing) {
    if (existing.quantity >= product.stock) {
      showToast(`Stock máximo disponible: ${product.stock} unidades.`, 'warning');
      return;
    }
    existing.quantity++;
  } else {
    if (product.stock <= 0) {
      showToast('Producto agotado.', 'error');
      return;
    }
    state.cart.push({ ...product, quantity: 1 });
  }

  renderCart();
  renderPosCatalog();
}

function updateCartQty(productId, delta) {
  const item = state.cart.find(i => sameId(i.id, productId));
  const product = state.products.find(i => sameId(i.id, productId));
  if (!item || !product) return;

  const newQty = item.quantity + delta;
  if (newQty <= 0) return removeFromCart(productId);
  if (newQty > product.stock) {
    showToast(`Stock máximo disponible: ${product.stock} unidades.`, 'warning');
    return;
  }

  item.quantity = newQty;
  renderCart();
  renderPosCatalog();
}

function removeFromCart(productId) {
  state.cart = state.cart.filter(i => !sameId(i.id, productId));
  renderCart();
  renderPosCatalog();
}

function renderCart() {
  const container = document.getElementById('pos-cart-items');
  const countBadge = document.getElementById('cart-items-count');
  if (!container) return;

  const totalItems = state.cart.reduce((sum, item) => sum + item.quantity, 0);
  if (countBadge) countBadge.textContent = totalItems;

  if (state.cart.length === 0) {
    container.innerHTML = `
      <div class="py-6 text-center px-4 border border-dashed border-line rounded-xl">
        <p class="text-[13px] font-semibold text-ink">Todavía no hay productos</p>
        <p class="text-[11px] text-slate-500 mt-0.5">Agrega artículos del catálogo para iniciar.</p>
      </div>
    `;
    renderCartTotals();
    return;
  }

  container.innerHTML = state.cart.map(item => {
    const lineTotalWithIva = consumerPriceIncludesIva()
      ? item.price * item.quantity
      : item.price * item.quantity * (1 + TAX_CONFIG.IVA_RATE);
    return `
      <div class="flex items-center justify-between p-2.5 rounded-xl bg-brand-pearlLight border border-line">
        <div class="flex-1 pr-2 min-w-0">
          <div class="flex items-center gap-1.5">
            <span class="text-[10px] font-mono text-ink/50 font-semibold">${escapeHtml(item.code)}</span>
            <span class="text-[10px] text-clay font-medium truncate">${escapeHtml(item.category)}</span>
          </div>
          <p class="text-xs font-semibold text-ink truncate" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</p>
          <div class="text-[11px] text-ink/60 font-mono mt-0.5">
            ${formatCurrency(item.price)} c/u${consumerPriceIncludesIva() ? ' IVA incl.' : ''} · <span class="font-semibold text-ink">${formatCurrency(lineTotalWithIva)} c/IVA</span>
          </div>
        </div>

        <div class="flex items-center gap-1 bg-white border border-line rounded-lg px-1 py-0.5">
          <button type="button" data-action="cart-dec" data-id="${escapeHtml(item.id)}" class="w-6 h-6 flex items-center justify-center text-ink/60 hover:text-clay hover:bg-brand-pearl rounded text-sm font-semibold">−</button>
          <span class="w-5 text-center text-xs font-bold font-mono text-ink">${item.quantity}</span>
          <button type="button" data-action="cart-inc" data-id="${escapeHtml(item.id)}" class="w-6 h-6 flex items-center justify-center text-ink/60 hover:text-moss hover:bg-moss/10 rounded text-sm font-semibold">+</button>
        </div>

        <button type="button" data-action="cart-remove" data-id="${escapeHtml(item.id)}" class="ml-1.5 text-ink/40 hover:text-rose-600 p-1 rounded-lg hover:bg-rose-50" title="Eliminar">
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
  const totals = calculateInvoiceTotals(state.cart, retentionActive, {
    priceIncludesIva: consumerPriceIncludesIva()
  });

  const subtotalEl = document.getElementById('calc-subtotal');
  const ivaEl = document.getElementById('calc-iva');
  const retRowEl = document.getElementById('calc-retention-row');
  const retAmountEl = document.getElementById('calc-retention');
  const totalEl = document.getElementById('calc-total');
  const changeEl = document.getElementById('cash-change');
  const checkoutBtn = document.getElementById('btn-checkout');

  if (subtotalEl) subtotalEl.textContent = formatCurrency(totals.baseGravada);
  if (ivaEl) ivaEl.textContent = formatCurrency(totals.ivaDebito);

  if (retRowEl && retAmountEl) {
    if (retentionActive && totals.baseGravada >= TAX_CONFIG.MIN_RETENTION_BASE) {
      retRowEl.classList.remove('hidden');
      retRowEl.classList.add('flex');
      retAmountEl.textContent = `- ${formatCurrency(totals.retencion1)}`;
    } else {
      retRowEl.classList.add('hidden');
      retRowEl.classList.remove('flex');
    }
  }

  if (totalEl) totalEl.textContent = formatCurrency(totals.totalPagar);

  if (changeEl) {
    const diff = roundCurrency(state.cashReceived - totals.totalPagar);
    if (state.cashReceived <= 0 || totals.totalPagar <= 0) {
      changeEl.textContent = '$0.00';
      changeEl.style.color = '#17EE1A';
    } else if (diff < 0) {
      changeEl.textContent = `Falta ${formatCurrency(Math.abs(diff))}`;
      changeEl.style.color = '#F8C7A4';
    } else {
      changeEl.textContent = formatCurrency(diff);
      changeEl.style.color = '#17EE1A';
    }
  }

  if (checkoutBtn) {
    checkoutBtn.disabled = state.cart.length === 0;
  }
}

async function processCheckout() {
  if (state.cart.length === 0) {
    return showToast('El ticket no contiene artículos para facturar.', 'warning');
  }
  if (isMovementBlocked(todayISO())) {
    return showToast('El período está cerrado. No se pueden facturar ventas con fecha de hoy.', 'error');
  }

  const validation = validateCustomerData(state.docType, { ...state.customer });
  if (!validation.isValid) {
    return showToast(validation.errors[0], 'error');
  }

  for (const item of state.cart) {
    const prod = state.products.find(p => sameId(p.id, item.id));
    if (!prod || prod.stock < item.quantity) {
      return showToast(`Stock insuficiente para "${item.name}". Disponible: ${prod ? prod.stock : 0}`, 'error');
    }
  }

  const applyRetention = state.docType === 'CCF' && state.applyRetention;
  const localTotals = calculateInvoiceTotals(state.cart, applyRetention, {
    priceIncludesIva: consumerPriceIncludesIva()
  });

  if (state.paymentMethod === 'cash' && state.cashReceived > 0 && state.cashReceived < localTotals.totalPagar) {
    return showToast('El efectivo recibido es menor al total a pagar.', 'warning');
  }

  const checkoutBtn = document.getElementById('btn-checkout');
  if (checkoutBtn) checkoutBtn.disabled = true;

  const tipoDte = state.docType === 'CCF' ? '03' : '01';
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
        } catch {
          // Fallback local si falla lectura de detalle
        }
      } catch (error) {
        if (isBlockingApiError(error)) {
          showToast(error.message, 'error');
          return;
        }
        api.online = false;
        setApiStatus(false);
        showToast('API no disponible: la venta se guardó localmente.', 'warning');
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
        paid: state.paymentMethod !== 'credit',
        customer: customerData,
        items: localTotals.items,
        totals: localTotals,
        timestamp: new Date().toISOString()
      };

      if (persistLocally) {
        state.sales.unshift(sale);
        state.saveSales();
        appendJournalEntry(createJournalEntry(sale, state.nextEntryNumber()));
      }
    }

    state.cart = [];
    state.cashReceived = 0;
    state.applyRetention = false;
    state.paymentMethod = 'cash';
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
    if (paymentSelect) paymentSelect.value = 'cash';
    document.getElementById('cash-tendered-row')?.classList.remove('hidden');

    const retentionSwitch = document.getElementById('retention-switch');
    if (retentionSwitch) retentionSwitch.checked = false;

    ['cust-fac-name', 'cust-fac-doc', 'cust-ccf-name', 'cust-ccf-nrc', 'cust-ccf-nit', 'cust-ccf-giro', 'cust-ccf-address', 'cash-received'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = '';
    });

    if (created) {
      await syncFromApi({ silent: true });
      sale = state.sales.find(s => sameId(s.ventaId, created.ventaId)) || sale;
    }

    renderAll();
    showToast(`Venta confirmada: ${sale.voucherNumber}`, 'success');
    openVoucherModal(sale);
  } finally {
    if (checkoutBtn) checkoutBtn.disabled = state.cart.length === 0;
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
      summaryBadge.innerHTML = `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-moss/10 text-moss border border-moss/20"><span class="w-2 h-2 rounded-full bg-moss"></span> Cuadrado: debe = haber</span>`;
    } else {
      summaryBadge.innerHTML = `<span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200"><span class="w-2 h-2 rounded-full bg-rose-500"></span> Descuadre: ${formatCurrency(ledgerSummary.difference)}</span>`;
    }
  }

  if (state.journalEntries.length === 0) {
    container.innerHTML = `
      <div class="py-16 text-center text-ink/50 bg-white rounded-2xl border border-line">
        <p class="text-base font-semibold text-ink/70">Acá aparecerán los asientos</p>
        <p class="text-xs text-ink/50 mt-1 max-w-md mx-auto">Inicia registrando el <strong>Asiento de apertura</strong> o factura una venta desde el POS para generar partidas dobles con costo de ventas.</p>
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
        <div class="app-panel-head flex-wrap justify-between">
          <div class="flex items-center gap-3">
            <span class="px-2.5 py-1 rounded-lg text-xs font-semibold bg-white text-ink border border-line font-mono">
              Partida ${String(entry.entryNumber).padStart(4, '0')}
            </span>
            <span class="text-xs text-ink/55 font-medium">${escapeHtml(formattedDate)}</span>
            <span class="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-brand-navy/10 text-brand-navy border border-brand-navy/20">
              Ref: ${escapeHtml(entry.voucherNumber)}
            </span>
          </div>
          <div>
            ${entry.isBalanced
              ? `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-moss bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">✓ Cuadrada</span>`
              : `<span class="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200">Descuadrada</span>`}
          </div>
        </div>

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
                  <td class="py-2.5 px-4 font-semibold text-ink/70">${escapeHtml(row.code)}</td>
                  <td class="py-2.5 px-4 font-sans">
                    <p class="font-semibold text-ink ${row.credit > 0 ? 'pl-4' : ''}">
                      ${row.credit > 0 ? 'a) ' : ''}${escapeHtml(row.accountName)}
                    </p>
                    <p class="text-[11px] text-ink/50 ${row.credit > 0 ? 'pl-8' : 'pl-3'}">
                      ${escapeHtml(row.subCode)} · ${escapeHtml(row.subName)}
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
            <tfoot class="bg-brand-pearl font-mono font-bold text-ink border-t border-line">
              <tr>
                <td colspan="2" class="py-2 px-4 text-right font-sans text-xs text-ink/60">Sumas iguales</td>
                <td class="py-2 px-4 text-right text-moss font-bold">${formatCurrency(entry.totalDebit)}</td>
                <td class="py-2 px-4 text-right text-moss font-bold">${formatCurrency(entry.totalCredit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div class="px-5 py-2.5 bg-brand-pearlLight/60 border-t border-line text-xs text-ink/70 flex items-start gap-2">
          <span class="font-semibold text-ink/80 shrink-0">Concepto:</span>
          <p class="italic">${escapeHtml(entry.glosa)}</p>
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

// --- MÓDULO 2.5: REPORTES CONTABLES Y MAYORIZACIÓN (CUENTAS T) ---
function renderTAccountsView(journalEntries) {
  const grid = document.getElementById('taccounts-grid');
  const badge = document.getElementById('taccounts-count-badge');
  if (!grid) return;

  const accounts = generateTAccounts(journalEntries);
  if (badge) badge.textContent = `${accounts.length} ${accounts.length === 1 ? 'cuenta' : 'cuentas'}`;

  if (accounts.length === 0) {
    grid.innerHTML = `
      <div class="col-span-full py-12 text-center text-ink/50 bg-white rounded-2xl border border-line text-xs">
        Todavía no hay movimientos mayorizados. Registra un asiento de apertura o una venta.
      </div>
    `;
    return;
  }

  grid.innerHTML = accounts.map(acc => {
    const maxRows = Math.max(acc.debits.length, acc.credits.length, 1);
    const rowsHtml = Array.from({ length: maxRows }).map((_, i) => {
      const deb = acc.debits[i];
      const cred = acc.credits[i];
      return `
        <div class="grid grid-cols-2 divide-x divide-line text-[11px] font-mono">
          <div class="px-2.5 py-1.5 flex justify-between">
            <span class="text-ink/45">${deb ? `P-${deb.entryNumber}` : ''}</span>
            <span class="font-semibold text-moss app-num">${deb ? formatCurrency(deb.amount) : ''}</span>
          </div>
          <div class="px-2.5 py-1.5 flex justify-between">
            <span class="text-ink/45">${cred ? `P-${cred.entryNumber}` : ''}</span>
            <span class="font-semibold text-brand-navy app-num">${cred ? formatCurrency(cred.amount) : ''}</span>
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="app-panel flex flex-col">
        <div class="px-3.5 py-2.5 bg-brand-pearl border-b border-line">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono text-[11px] font-bold text-ink">${escapeHtml(acc.subCode || acc.code)}</span>
            <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white border border-line text-ink/60">${escapeHtml(acc.type)}</span>
          </div>
          <p class="text-xs font-bold text-ink truncate mt-0.5" title="${escapeHtml(acc.subName)}">${escapeHtml(acc.subName)}</p>
        </div>

        <div class="grid grid-cols-2 divide-x divide-line border-b-2 border-ink bg-brand-pearlLight text-[10px] font-bold uppercase text-ink/60 text-center">
          <div class="py-1">Debe (Cargos)</div>
          <div class="py-1">Haber (Abonos)</div>
        </div>

        <div class="divide-y divide-line flex-1">
          ${rowsHtml}
        </div>

        <div class="grid grid-cols-2 divide-x divide-line border-t border-line bg-brand-pearlLight font-mono text-[11px] font-bold">
          <div class="px-2.5 py-1.5 text-right text-moss app-num">${formatCurrency(acc.totalDebit)}</div>
          <div class="px-2.5 py-1.5 text-right text-brand-navy app-num">${formatCurrency(acc.totalCredit)}</div>
        </div>

        <div class="px-3 py-2 bg-ink text-white flex justify-between items-center text-[11px]">
          <span class="font-medium">${acc.saldoDeudor > 0 ? 'Saldo Deudor' : acc.saldoAcreedor > 0 ? 'Saldo Acreedor' : 'Cuenta Saldada'}</span>
          <span class="font-mono font-bold app-num text-brand-gold">
            ${formatCurrency(acc.saldoDeudor > 0 ? acc.saldoDeudor : acc.saldoAcreedor)}
          </span>
        </div>
      </div>
    `;
  }).join('');
}

function renderReportsView() {
  const trialBody = document.getElementById('report-trialbalance-tbody');
  if (!trialBody) return;

  const journalEntries = state.journalEntries;
  renderTAccountsView(journalEntries);
  const period = monthPeriod(todayISO()) || {};
  const unadjustedEntries = entriesForTrialBalance(journalEntries, { adjusted: false });
  const adjustedEntries = entriesForTrialBalance(journalEntries, { adjusted: true });

  const trial = generateTrialBalance(unadjustedEntries);
  const adjusted = generateTrialBalance(adjustedEntries);
  const income = generateClassIncomeStatement(journalEntries);
  const balance = generateBalanceSheet(journalEntries);
  const opening = generateBalanceSheet(journalEntries.filter(entry => entry.docType === 'APERTURA'));
  const f07 = generateF07Summary(state.sales, state.purchases, state.expenses);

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
    return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold border ${tones[tone]}">${escapeHtml(text)}</span>`;
  };
  const emptyRow = (cols, message) => `<tr><td colspan="${cols}" class="py-10 text-center text-ink/50 text-xs">${escapeHtml(message)}</td></tr>`;
  const isEmpty = journalEntries.length === 0;

  setText('report-trialbalance-count', trial.accounts.length);
  setText('report-trialbalance-debit', formatCurrency(trial.totalDebit));
  setText('report-trialbalance-credit', formatCurrency(trial.totalCredit));
  setText('report-trialbalance-difference', formatCurrency(trial.difference));
  setText('report-trialbalance-tfoot-debit', formatCurrency(trial.totalDebit));
  setText('report-trialbalance-tfoot-credit', formatCurrency(trial.totalCredit));
  setText('report-trialbalance-tfoot-deudor', formatCurrency(trial.accounts.reduce((sum, acc) => sum + acc.saldoDeudor, 0)));
  setText('report-trialbalance-tfoot-acreedor', formatCurrency(trial.accounts.reduce((sum, acc) => sum + acc.saldoAcreedor, 0)));
  setHtml('report-trialbalance-badge', isEmpty ? pill('Sin movimientos', 'muted') : pill(trial.balanced ? 'Sumas iguales' : 'Descuadrado', trial.balanced ? 'ok' : 'warn'));

  trialBody.innerHTML = trial.accounts.length
    ? trial.accounts.map(acc => `
        <tr class="hover:bg-brand-pearlLight transition-colors">
          <td class="py-2.5 px-3 font-mono font-semibold text-ink/70">${escapeHtml(acc.code)}</td>
          <td class="py-2.5 px-3 font-sans">
            <p class="font-semibold text-ink">${escapeHtml(acc.name)}</p>
            <p class="text-[11px] text-ink/50">${escapeHtml(acc.subCode)} · ${escapeHtml(acc.subName)}</p>
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.totalDebit > 0 ? 'text-moss' : 'text-ink/35'}">${acc.totalDebit > 0 ? formatCurrency(acc.totalDebit) : '—'}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.totalCredit > 0 ? 'text-brand-navy' : 'text-ink/35'}">${acc.totalCredit > 0 ? formatCurrency(acc.totalCredit) : '—'}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.saldoDeudor > 0 ? 'text-ink' : 'text-ink/35'}">${acc.saldoDeudor > 0 ? formatCurrency(acc.saldoDeudor) : '—'}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num ${acc.saldoAcreedor > 0 ? 'text-ink' : 'text-ink/35'}">${acc.saldoAcreedor > 0 ? formatCurrency(acc.saldoAcreedor) : '—'}</td>
        </tr>
      `).join('')
    : emptyRow(6, 'Cuando factures desde el POS, acá aparecerán las cuentas con sus sumas y saldos.');

  const headerHtml = title => {
    const head = statementHeading(title, period);
    return `<div class="text-center py-3">
      <p class="text-sm font-bold text-ink">${escapeHtml(head.company)}</p>
      <p class="text-[11px] text-ink/60">NIT ${escapeHtml(head.nit)} · NRC ${escapeHtml(head.nrc)}</p>
      <p class="text-xs font-semibold text-ink mt-1">${escapeHtml(head.title)}</p>
      <p class="text-[11px] text-ink/70">${escapeHtml(head.range)}</p>
      <p class="text-[11px] italic text-ink/60">${escapeHtml(head.currency)}</p>
    </div>`;
  };
  const signHtml = `<div class="grid grid-cols-2 gap-10 px-8 py-6 text-center text-[11px] text-ink/70">
    <div><div class="border-t border-ink/30 mt-10 pt-2">Propietario</div></div>
    <div><div class="border-t border-ink/30 mt-10 pt-2">Contador</div></div>
  </div>`;
  setHtml('report-income-head', headerHtml('Estado de resultados'));
  setHtml('report-balance-head', headerHtml('Estado de situación financiera'));
  setHtml('report-adjusted-head', headerHtml('Balance de comprobación ajustado'));
  setHtml('report-opening-head', headerHtml('Estado de situación financiera inicial'));
  setHtml('report-income-sign', signHtml);
  setHtml('report-opening-sign', signHtml);

  setText('report-income-revenue', formatCurrency(income.ventasNetas));
  setText('report-income-cost', formatCurrency(income.costo));
  setText('report-income-gross', formatCurrency(income.utilidadBruta));
  setText('report-income-expense', formatCurrency(roundCurrency(income.gastosVenta + income.gastosAdmin)));
  setText('report-income-net', formatCurrency(income.utilidadNeta));
  setText('report-income-revenue-total', formatCurrency(income.ventasNetas));
  setText('report-income-cost-total', formatCurrency(income.costo));
  setText('report-income-expense-total', formatCurrency(roundCurrency(income.gastosVenta + income.gastosAdmin)));
  const formalLine = (label, amount, strong = false) => `<tr class="${strong ? 'bg-brand-pearlLight font-semibold' : ''}"><td class="py-2 px-3">${label}</td><td class="py-2 px-3 text-right font-mono app-num">${formatCurrency(amount)}</td></tr>`;
  setHtml('report-income-formal', [
    formalLine('Ventas', income.ventas),
    formalLine('(-) Devoluciones sobre ventas', income.devoluciones),
    formalLine('Ventas netas', income.ventasNetas, true),
    formalLine('(-) Costo de ventas', income.costo),
    formalLine('Utilidad bruta', income.utilidadBruta, true),
    formalLine('(-) Gastos de venta', income.gastosVenta),
    formalLine('(-) Gastos de administración', income.gastosAdmin),
    formalLine('Utilidad de operación', income.utilidadOperacion, true),
    formalLine('(-) ISR pago a cuenta', income.isr),
    formalLine('Utilidad neta', income.utilidadNeta, true)
  ].join(''));
  setHtml('report-income-badge', isEmpty ? pill('Sin movimientos', 'muted') : pill('NIIF PYMES', 'ok'));

  const accountRows = list => list.length
    ? list.map(acc => `
        <tr class="hover:bg-brand-pearlLight transition-colors">
          <td class="py-2.5 px-3 font-sans">
            <p class="font-semibold text-ink">${escapeHtml(acc.subName || acc.name)}</p>
            <p class="font-mono text-[11px] text-ink/50">${escapeHtml(acc.code)} · ${escapeHtml(acc.subCode)}</p>
          </td>
          <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-ink">${formatCurrency(acc.saldoNatural)}</td>
        </tr>
      `).join('')
    : emptyRow(2, 'Sin movimientos');

  const detailIncome = generateIncomeStatement(entriesForTrialBalance(journalEntries, { adjusted: true }));
  setHtml('report-income-revenue-tbody', accountRows(detailIncome.revenueAccounts));
  setHtml('report-income-cost-tbody', accountRows(detailIncome.costAccounts));
  setHtml('report-income-expense-tbody', accountRows(detailIncome.expenseAccounts));

  const trialRows = book => book.accounts.length
    ? book.accounts.map(acc => `
        <tr class="hover:bg-brand-pearlLight transition-colors">
          <td class="py-2.5 px-3 font-sans"><p class="font-semibold text-ink">${escapeHtml(acc.subName || acc.name)}</p><p class="font-mono text-[11px] text-ink/50">${escapeHtml(acc.subCode)}</p></td>
          <td class="py-2.5 px-3 text-right font-mono app-num">${acc.totalDebit ? formatCurrency(acc.totalDebit) : '—'}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num">${acc.totalCredit ? formatCurrency(acc.totalCredit) : '—'}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num">${acc.saldoDeudor ? formatCurrency(acc.saldoDeudor) : '—'}</td>
          <td class="py-2.5 px-3 text-right font-mono app-num">${acc.saldoAcreedor ? formatCurrency(acc.saldoAcreedor) : '—'}</td>
        </tr>`).join('')
    : emptyRow(5, 'Sin movimientos para este balance.');
  setHtml('report-adjusted-tbody', trialRows(adjusted));
  setText('report-adjusted-debit', formatCurrency(adjusted.totalDebit));
  setText('report-adjusted-credit', formatCurrency(adjusted.totalCredit));
  setText('report-adjusted-deudor', formatCurrency(adjusted.accounts.reduce((sum, acc) => sum + acc.saldoDeudor, 0)));
  setText('report-adjusted-acreedor', formatCurrency(adjusted.accounts.reduce((sum, acc) => sum + acc.saldoAcreedor, 0)));
  setHtml('report-adjusted-badge', pill(adjusted.balanced ? 'Sumas iguales' : 'Descuadrado', adjusted.balanced ? 'ok' : 'warn'));
  setText('report-opening-assets', formatCurrency(opening.totalAssets));
  setText('report-opening-liabilities', formatCurrency(opening.totalLiabilities));
  setText('report-opening-equity', formatCurrency(opening.totalEquity));
  setHtml('report-opening-tbody', accountRows([...opening.assets, ...opening.liabilities, ...opening.equityAccounts]));

  setText('report-balance-assets', formatCurrency(balance.totalAssets));
  setText('report-balance-liabilities', formatCurrency(balance.totalLiabilities));
  setText('report-balance-equity', formatCurrency(balance.totalEquity));
  setText('report-balance-total-right', formatCurrency(balance.totalLiabilitiesAndEquity));
  setText('report-balance-assets-total', formatCurrency(balance.totalAssets));
  setText('report-balance-liabilities-total', formatCurrency(balance.totalLiabilitiesAndEquity));
  setHtml('report-balance-badge', isEmpty ? pill('Sin movimientos', 'muted') : pill(balance.balanced ? 'Balance cuadrado' : 'No cuadra', balance.balanced ? 'ok' : 'warn'));
  const balancePanel = document.querySelector('[data-report-panel="balance"] .app-panel');
  if (balancePanel && !document.getElementById('report-balance-sign')) {
    const sign = document.createElement('div');
    sign.id = 'report-balance-sign';
    balancePanel.appendChild(sign);
  }
  setHtml('report-balance-sign', signHtml);

  setHtml('report-balance-assets-tbody', accountRows(balance.assets));
  setHtml('report-balance-liabilities-tbody', accountRows(balance.liabilities));
  setHtml('report-balance-equity-tbody', `
    ${accountRows(balance.equityAccounts)}
    ${balance.utilidadNeta !== 0 ? `
      <tr class="bg-brand-pearlLight/60 font-semibold">
        <td class="py-2.5 px-3 font-sans">
          <p class="font-semibold text-ink">Utilidad neta del ejercicio (pendiente de cierre)</p>
          <p class="font-mono text-[11px] text-ink/50">3102 · Resultado acumulado</p>
        </td>
        <td class="py-2.5 px-3 text-right font-mono app-num text-brand-navy">${formatCurrency(balance.utilidadNeta)}</td>
      </tr>
    ` : ''}
  `);

  setText('report-f07-consumidor', formatCurrency(f07.ventasConsumidorFinal));
  setText('report-f07-debito-consumidor', formatCurrency(f07.debitoConsumidorFinal));
  setText('report-f07-contribuyentes', formatCurrency(f07.ventasContribuyentes));
  setText('report-f07-debito-contribuyentes', formatCurrency(f07.debitoContribuyentes));
  setText('report-f07-total-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('report-f07-credito', formatCurrency(f07.totalCreditoFiscal));
  setText('report-f07-retenciones', formatCurrency(f07.totalRetenciones1));
  setText('report-f07-remanente', formatCurrency(f07.remanenteCreditoFiscal));
  setText('report-f07-neto', formatCurrency(f07.impuestoNetoAPagar));
  setText('report-f07-tfoot-ventas', formatCurrency(f07.totalVentasGravadas));
  setText('report-f07-tfoot-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('report-f07-count', `${state.sales.length} ${state.sales.length === 1 ? 'venta' : 'ventas'}`);
}

// --- MÓDULO 2.6: LIBROS FISCALES ---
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
    return `<span class="px-2.5 py-1 rounded-full text-[11px] font-semibold border ${tones[tone]}">${escapeHtml(text)}</span>`;
  };
  const emptyRow = (cols, message) => `<tr><td colspan="${cols}" class="py-10 text-center text-ink/50 text-xs">${escapeHtml(message)}</td></tr>`;

  const activePurchases = state.purchases.filter(item => !item.voided);
  const activeExpenses = state.expenses.filter(item => !item.voided);
  const sum = (list, key) => roundCurrency(list.reduce((acc, item) => acc + (Number(item[key]) || 0), 0));
  const sumSale = (list, key) => roundCurrency(list.reduce((acc, sale) => acc + (Number(sale.totals?.[key]) || 0), 0));
  const purchaseBase = sum(activePurchases, 'baseGravada');
  const purchaseIva = sum(activePurchases, 'ivaCredito');
  const expenseBase = sum(activeExpenses, 'baseGravada');
  const expenseIva = sum(activeExpenses, 'ivaCredito');
  const creditoTotal = roundCurrency(purchaseIva + expenseIva);
  const f07 = generateF07Summary(state.sales, state.purchases, state.expenses);
  const fcfSales = state.sales.filter(sale => sale.docType !== 'CCF');
  const ccfSales = state.sales.filter(sale => sale.docType === 'CCF');
  const retentionSales = ccfSales.filter(sale => sale.totals?.retencion1 > 0);
  const ivaNeto = roundCurrency(f07.totalDebitoFiscal - creditoTotal - f07.totalRetenciones1);

  setText('purchase-count', activePurchases.length);
  setText('purchase-base-total', formatCurrency(purchaseBase));
  setText('purchase-iva-total', formatCurrency(purchaseIva));
  setText('purchase-total-total', formatCurrency(roundCurrency(purchaseBase + purchaseIva)));

  const moneyCell = amount => `<td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(amount)}</td>`;
  const ivaBookRow = (row, action = '') => `
    <tr class="hover:bg-brand-pearlLight transition-colors">
      <td class="py-2.5 px-3 font-mono text-ink/60">${escapeHtml(formatShortDate(row.date))}</td>
      <td class="py-2.5 px-3 font-mono text-ink/70">${escapeHtml(row.docNumber || '—')}</td>
      <td class="py-2.5 px-3 font-mono text-ink/70">${escapeHtml(row.nrc || '—')}</td>
      <td class="py-2.5 px-3 font-semibold text-ink">${escapeHtml(row.name || '—')}</td>
      ${moneyCell(row.exempt || 0)}
      ${moneyCell(row.taxed || 0)}
      ${moneyCell(row.iva || 0)}
      <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-brand-navy">${formatCurrency(row.total || 0)}</td>
      ${action}
    </tr>`;
  const bookTotal = (rows, action = '') => {
    const add = key => roundCurrency(rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0));
    return ivaBookRow({ date: '', docNumber: '', nrc: '', name: 'Totales', exempt: add('exempt'), taxed: add('taxed'), iva: add('iva'), total: add('total') }, action);
  };
  const purchaseRows = [
    ...state.purchases.map(p => ({
      date: p.date, docNumber: p.docNumber, nrc: p.nrc, name: p.supplier,
      exempt: 0, taxed: p.voided ? 0 : p.baseGravada, iva: p.voided ? 0 : p.ivaCredito, total: p.voided ? 0 : p.total,
      action: p.voided
        ? '<td class="py-2.5 px-3 text-center"><span class="text-[11px] font-semibold text-ink/45">Anulada</span></td>'
        : `<td class="py-2.5 px-3 text-center"><button type="button" data-action="void-purchase" data-id="${escapeHtml(p.id)}" class="text-[11px] font-semibold text-rose-700">Anular</button></td>`
    })),
    ...state.purchaseCreditNotes.map(note => ({
      date: note.date, docNumber: note.docNumber, nrc: note.nrc, name: `NC ${note.supplier}`,
      exempt: 0, taxed: -note.base, iva: -note.iva, total: -note.total, action: '<td></td>'
    }))
  ];
  purchaseBody.innerHTML = purchaseRows.length
    ? purchaseRows.map(row => ivaBookRow(row, row.action)).join('') + bookTotal(purchaseRows, '<td></td>')
    : emptyRow(9, 'Registra tu primera compra con el formulario de arriba.');

  // Libro Ventas Consumidor Final
  setText('fiscal-fcf-count', fcfSales.length);
  setText('fiscal-fcf-base', formatCurrency(sumSale(fcfSales, 'baseGravada')));
  setText('fiscal-fcf-iva', formatCurrency(sumSale(fcfSales, 'ivaDebito')));
  setText('fiscal-fcf-total', formatCurrency(sumSale(fcfSales, 'totalPagar')));

  const fcfBody = document.getElementById('fiscal-fcf-tbody');
  if (fcfBody) {
    const fcfNotes = state.salesCreditNotes.filter(note => note.docType !== 'CCF');
    const fcfRows = [
      ...fcfSales.map(sale => ({
        date: sale.timestamp, docNumber: sale.voucherNumber, nrc: '—',
        name: sale.customer?.name || 'Consumidor final',
        exempt: 0, taxed: sale.totals?.baseGravada, iva: sale.totals?.ivaDebito, total: sale.totals?.totalPagar
      })),
      ...fcfNotes.map(note => ({
        date: note.date, docNumber: note.docNumber, nrc: '—', name: `NC ${note.customer}`,
        exempt: 0, taxed: -note.base, iva: -note.iva, total: -note.total
      }))
    ];
    fcfBody.innerHTML = fcfRows.length
      ? fcfRows.map(row => ivaBookRow(row)).join('') + bookTotal(fcfRows)
      : emptyRow(8, 'Todavía no hay facturas de consumidor final emitidas.');
  }

  // Libro Ventas Contribuyentes
  setText('fiscal-sales-count', ccfSales.length);
  setText('fiscal-sales-base', formatCurrency(sumSale(ccfSales, 'baseGravada')));
  setText('fiscal-sales-iva', formatCurrency(sumSale(ccfSales, 'ivaDebito')));
  setText('fiscal-sales-total', formatCurrency(sumSale(ccfSales, 'totalPagar')));

  const salesBody = document.getElementById('fiscal-sales-tbody');
  if (salesBody) {
    const ccfNotes = state.salesCreditNotes.filter(note => note.docType === 'CCF');
    const ccfRows = [
      ...ccfSales.map(sale => ({
        date: sale.timestamp, docNumber: sale.voucherNumber, nrc: sale.customer?.nrc || '—',
        name: sale.customer?.businessName || sale.customer?.name || 'Contribuyente',
        exempt: 0, taxed: sale.totals?.baseGravada, iva: sale.totals?.ivaDebito, total: sale.totals?.totalPagar
      })),
      ...ccfNotes.map(note => ({
        date: note.date, docNumber: note.docNumber, nrc: note.nrc || '—', name: `NC ${note.customer}`,
        exempt: 0, taxed: -note.base, iva: -note.iva, total: -note.total
      }))
    ];
    salesBody.innerHTML = ccfRows.length
      ? ccfRows.map(row => ivaBookRow(row)).join('') + bookTotal(ccfRows)
      : emptyRow(8, 'Todavía no hay comprobantes de crédito fiscal emitidos.');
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
              <td class="py-2.5 px-3 font-mono text-ink/60">${escapeHtml(formatShortDate(sale.timestamp))}</td>
              <td class="py-2.5 px-3 font-mono font-semibold text-ink/70">${escapeHtml(sale.voucherNumber || '—')}</td>
              <td class="py-2.5 px-3 font-semibold text-ink">${escapeHtml(customer.businessName || customer.name || '—')}</td>
              <td class="py-2.5 px-3 font-mono text-ink/70">${escapeHtml(customer.nrc || customer.nit || '—')}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(totals.baseGravada)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(totals.ivaDebito)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-clay">${formatCurrency(totals.retencion1)}</td>
              <td class="py-2.5 px-3 text-right font-mono app-num text-brand-navy">${formatCurrency(totals.totalPagar)}</td>
            </tr>
          `;
        }).join('')
      : emptyRow(8, 'No hay ventas con retención del 1%. Aplica solo en CCF con base ≥ $100.');
  }

  setText('expense-count', activeExpenses.length);
  setText('expense-base-total', formatCurrency(expenseBase));
  setText('expense-iva-total', formatCurrency(expenseIva));
  setText('expense-total-total', formatCurrency(roundCurrency(expenseBase + expenseIva)));

  const expenseBody = document.getElementById('expense-tbody');
  if (expenseBody) {
    expenseBody.innerHTML = state.expenses.length
      ? state.expenses.map(expense => `
          <tr class="hover:bg-brand-pearlLight transition-colors">
            <td class="py-2.5 px-3 font-mono text-ink/60">${escapeHtml(formatShortDate(expense.date))}</td>
            <td class="py-2.5 px-3"><span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-pearl text-ink/70 border border-line">${escapeHtml(expense.category)}</span></td>
            <td class="py-2.5 px-3">
              <p class="font-semibold text-ink">${escapeHtml(expense.description)}</p>
              ${expense.isrRetention > 0 ? `<p class="text-[10px] text-clay font-mono">ISR 10% retenido: ${formatCurrency(expense.isrRetention)}</p>` : ''}
            </td>
            <td class="py-2.5 px-3 text-ink/60">${escapeHtml(expense.provider || '—')}</td>
            <td class="py-2.5 px-3 text-right font-mono app-num">${formatCurrency(expense.baseGravada)}</td>
            <td class="py-2.5 px-3 text-right font-mono app-num text-moss">${formatCurrency(expense.ivaCredito)}</td>
            <td class="py-2.5 px-3 text-right font-mono app-num font-semibold text-brand-navy">${formatCurrency(expense.total)}</td>
            <td class="py-2.5 px-3 text-center">
              ${expense.voided
                ? '<span class="text-[11px] font-semibold text-ink/45">Anulado</span>'
                : `<button type="button" data-action="void-expense" data-id="${escapeHtml(expense.id)}" class="text-[11px] font-semibold text-rose-700 hover:text-rose-900">Anular</button>`}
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
  setText('iva-neto-label', ivaNeto >= 0 ? 'IVA a pagar' : 'Remanente a favor');
  setText('iva-neto', formatCurrency(Math.abs(ivaNeto)));
  setHtml('iva-badge', pill(ivaNeto >= 0 ? 'Resultado a pagar' : 'Remanente próximo mes', ivaNeto >= 0 ? 'warn' : 'info'));

  setText('iva-detail-debito', formatCurrency(f07.totalDebitoFiscal));
  setText('iva-detail-compras', formatCurrency(purchaseIva));
  setText('iva-detail-gastos', formatCurrency(expenseIva));
  setText('iva-detail-credito', formatCurrency(creditoTotal));
  setText('iva-detail-retenciones', formatCurrency(f07.totalRetenciones1));
  setText('iva-detail-neto', formatCurrency(ivaNeto));
}

function voidBookEntry(collectionName, id, label) {
  const collection = state[collectionName];
  const target = collection.find(item => item.id === id);
  if (!target || target.voided) return;
  if (isMovementBlocked(todayISO())) {
    return showToast('El período está cerrado. No se puede anular con fecha de hoy.', 'error');
  }
  const original = state.journalEntries.find(entry => entry.id === target.journalEntryId);
  if (!original) {
    return showToast(`No se encontró la partida de ${label}. No se anuló para no dejar el mayor incompleto.`, 'error');
  }
  if (!confirm(`¿Anular ${label} ${target.docNumber || ''} con una partida de reversión? La partida original se conserva.`)) return;

  try {
    const reversal = createReversalEntry(original, state.nextEntryNumber(), `Anulación de ${label}.`);
    target.voided = true;
    target.reversalEntryId = reversal.id;
    original.reversed = true;
    if (collectionName === 'purchases') state.savePurchases();
    else state.saveExpenses();
    appendJournalEntry(reversal);
    state.saveJournal();
  } catch (error) {
    target.voided = false;
    target.reversalEntryId = undefined;
    if (collectionName === 'purchases') state.savePurchases();
    else state.saveExpenses();
    return showToast(error.message, 'error');
  }

  renderAll();
  showToast('Anulación registrada con partida de reversión. El asiento original sigue en el diario.', 'success');
}

function voidPurchase(id) {
  voidBookEntry('purchases', id, 'la compra');
}

function voidExpense(id) {
  voidBookEntry('expenses', id, 'el gasto');
}

// --- MÓDULO 3: HISTORIAL DE VENTAS Y COBROS ---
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
        <td colspan="9" class="py-12 text-center text-ink/50">
          Todavía no hay ventas en esta sesión.
        </td>
      </tr>
    `;
    return;
  }

  container.innerHTML = state.sales.map(s => {
    const dateStr = new Date(s.timestamp).toLocaleString('es-SV', { dateStyle: 'short', timeStyle: 'short' });
    const clientName = s.docType === 'CCF' ? s.customer.businessName : (s.customer.name || 'Consumidor Final');
    const isPendingCredit = s.paymentMethod === 'credit' && !s.paid;

    return `
      <tr class="hover:bg-brand-pearlLight transition-colors">
        <td class="py-3 px-4 font-mono font-bold text-brand-navy">${escapeHtml(s.voucherNumber)}</td>
        <td class="py-3 px-4 text-ink/55 text-xs">${escapeHtml(dateStr)}</td>
        <td class="py-3 px-4">
          <div class="flex flex-col gap-1 items-start">
            <span class="px-2 py-0.5 rounded-lg text-[11px] font-semibold ${
              s.docType === 'CCF' ? 'bg-clay/10 text-clay border border-clay/20' : 'bg-brand-navy/10 text-brand-navy border border-brand-navy/20'
            }">
              ${s.docType === 'CCF' ? 'Crédito fiscal' : 'Factura'}
            </span>
            ${isPendingCredit
              ? `<span class="text-[10px] font-semibold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded">Por cobrar</span>`
              : s.paymentMethod === 'credit'
              ? `<span class="text-[10px] font-semibold text-moss bg-emerald-50 px-1.5 py-0.5 rounded">Crédito cobrado</span>`
              : ''}
          </div>
        </td>
        <td class="py-3 px-4 font-medium text-ink text-xs max-w-[180px] truncate" title="${escapeHtml(clientName)}">
          ${escapeHtml(clientName)}
        </td>
        <td class="py-3 px-4 font-mono text-right text-xs">${formatCurrency(s.totals.baseGravada)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs text-clay">${formatCurrency(s.totals.ivaDebito)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs ${s.totals.retencion1 > 0 ? 'text-rose-600 font-semibold' : 'text-ink/40'}">
          ${s.totals.retencion1 > 0 ? formatCurrency(s.totals.retencion1) : '—'}
        </td>
        <td class="py-3 px-4 font-mono font-bold text-right text-xs text-brand-navy">${formatCurrency(s.totals.totalPagar)}</td>
        <td class="py-3 px-4 text-center">
          <div class="inline-flex items-center gap-1.5">
            <button
              type="button"
              data-action="view-voucher"
              data-id="${escapeHtml(s.id)}"
              class="text-ink/70 hover:text-clay bg-brand-pearl hover:bg-white border border-line px-2.5 py-1 rounded-lg text-xs font-semibold"
            >
              Ver
            </button>
            ${isPendingCredit ? `
              <button
                type="button"
                data-action="collect-credit"
                data-id="${escapeHtml(s.id)}"
                class="text-white bg-moss hover:bg-brand-dark px-2.5 py-1 rounded-lg text-xs font-semibold"
              >
                Cobrar
              </button>
            ` : ''}
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

function collectCreditSale(saleId) {
  const sale = state.sales.find(s => sameId(s.id, saleId));
  if (!sale || sale.paid) return;

  if (isMovementBlocked(todayISO())) {
    return showToast('El período está cerrado. No se puede registrar el cobro con fecha de hoy.', 'error');
  }
  const clientName = sale.docType === 'CCF' ? sale.customer.businessName : (sale.customer.name || 'Consumidor Final');
  if (!confirm(`¿Registrar cobro en efectivo de ${formatCurrency(sale.totals.totalPagar)} a "${clientName}"?`)) return;

  sale.paid = true;
  state.saveSales();

  const paymentEntry = createReceivablePaymentEntry({
    voucherNumber: sale.voucherNumber,
    customerLabel: clientName,
    amount: sale.totals.totalPagar,
    paymentMethod: 'cash',
    entryNumber: state.nextEntryNumber()
  });

  try {
    appendJournalEntry(paymentEntry);
  } catch (error) {
    sale.paid = false;
    state.saveSales();
    return showToast(error.message, 'error');
  }
  renderAll();
  showToast('Cobro registrado y abonado a Clientes Nacionales (110201).', 'success');
}

function viewSaleVoucher(saleId) {
  const sale = state.sales.find(s => sameId(s.id, saleId));
  if (sale) openVoucherModal(sale);
  else showToast('No se encontró la venta para mostrar el comprobante.', 'warning');
}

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
      ? `<img src="${escapeHtml(photo)}" alt="" class="w-10 h-10 rounded-lg object-cover bg-brand-pearl shrink-0" onerror="this.remove()">`
      : `<span class="w-10 h-10 rounded-lg bg-brand-pearl text-ink flex items-center justify-center shrink-0">${getProductIcon(p.icon)}</span>`;

    return `
      <tr class="hover:bg-brand-pearlLight transition-colors">
        <td class="py-3 px-4 font-mono font-bold text-ink/70">${escapeHtml(p.code)}</td>
        <td class="py-3 px-4">
          <div class="flex items-center gap-3">
            ${thumb}
            <div class="min-w-0">
              <p class="font-semibold text-ink text-xs">${escapeHtml(p.name)}</p>
              <p class="text-[11px] text-ink/55">${escapeHtml(p.description)}</p>
            </div>
          </div>
        </td>
        <td class="py-3 px-4">
          <span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-brand-pearl text-ink/70 border border-line">
            ${escapeHtml(p.category)}
          </span>
        </td>
        <td class="py-3 px-4 font-mono text-right text-xs text-ink/60">${formatCurrency(p.cost)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs">${formatCurrency(p.price)}</td>
        <td class="py-3 px-4 font-mono text-right text-xs font-semibold text-brand-navy">${formatCurrency(priceWithIva)}</td>
        <td class="py-3 px-4 text-center">
          <span class="font-mono font-bold text-sm ${isOutOfStock ? 'text-rose-600' : isLow ? 'text-clay' : 'text-ink'}">${p.stock}</span>
        </td>
        <td class="py-3 px-4 text-center">
          ${isOutOfStock
            ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700">Agotado</span>'
            : isLow
            ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-clay/15 text-clay">Poco stock</span>'
            : '<span class="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-moss/10 text-moss">Disponible</span>'}
        </td>
        <td class="py-3 px-4 text-center">
          <button
            type="button"
            data-action="open-restock"
            data-id="${escapeHtml(p.id)}"
            class="text-xs font-semibold px-2.5 py-1 rounded-lg bg-brand-pearl hover:bg-white border border-line text-ink/70 hover:text-clay"
          >
            Reponer
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function openRestockModal(productId) {
  const product = state.products.find(item => sameId(item.id, productId));
  const modal = document.getElementById('restock-modal');
  const nameEl = document.getElementById('restock-product-name');
  const input = document.getElementById('restock-quantity');
  if (!product || !modal || !nameEl || !input) return;

  state.pendingRestockId = productId;
  nameEl.textContent = product.name;
  input.value = '';
  modal.classList.remove('hidden');
  input.focus();
}

// --- MODAL DE COMPROBANTE TRIBUTARIO (DTE) ---
function openVoucherModal(sale) {
  state.activeModalVoucher = sale;
  const modal = document.getElementById('voucher-modal');
  const content = document.getElementById('voucher-printable-content');
  if (!modal || !content) return;

  const isCCF = sale.docType === 'CCF';
  const formattedDate = new Date(sale.timestamp).toLocaleString('es-SV', { dateStyle: 'long', timeStyle: 'medium' });
  const amountWords = numberToWords(sale.totals.totalPagar);

  content.innerHTML = `
    <div class="border-b border-line pb-4 mb-4">
      <div class="flex items-start justify-between gap-4">
        <div class="flex items-start gap-3">
          <div class="w-14 h-14 rounded-xl bg-brand-navy text-brand-pearl flex items-center justify-center font-bold text-2xl shrink-0">PO</div>
          <div>
            <h1 class="text-base font-semibold text-ink leading-tight">${escapeHtml(TAX_CONFIG.COMPANY.name)}</h1>
            <p class="text-xs font-medium text-clay">${escapeHtml(TAX_CONFIG.COMPANY.tradeName)}</p>
            <p class="text-[11px] text-ink/60 leading-tight mt-0.5">${escapeHtml(TAX_CONFIG.COMPANY.giro)}</p>
            <p class="text-[11px] text-ink/60 leading-tight mt-0.5">${escapeHtml(TAX_CONFIG.COMPANY.address)} · Tel: ${escapeHtml(TAX_CONFIG.COMPANY.phone)}</p>
            <div class="flex items-center gap-3 text-[11px] font-mono text-ink/70 mt-1 font-medium">
              <span>NIT: ${escapeHtml(TAX_CONFIG.COMPANY.nit)}</span>
              <span>NRC: ${escapeHtml(TAX_CONFIG.COMPANY.nrc)}</span>
            </div>
          </div>
        </div>

        <div class="border border-line rounded-xl p-3 text-center bg-brand-pearlLight min-w-[220px]">
          <p class="text-[11px] font-semibold text-clay">Documento de demostración</p>
          <h2 class="text-sm font-semibold text-ink py-1 border-y border-line my-1">
            ${isCCF ? 'Crédito fiscal' : 'Factura de consumidor final'}
          </h2>
          <p class="text-sm font-bold font-mono text-ink">${escapeHtml(sale.voucherNumber)}</p>
          <p class="text-[11px] font-mono text-ink/50 mt-1">Simulado · El Salvador</p>
        </div>
      </div>

      <div class="grid grid-cols-2 gap-2 mt-3 pt-2 border-t border-line text-[11px] font-mono text-ink/70 bg-brand-pearlLight p-2 rounded-lg">
        <div>
          <span class="font-semibold text-ink/80">UUID (simulado):</span><br/>
          <span class="break-all text-brand-navy font-medium">${escapeHtml(sale.dteUUID)}</span>
        </div>
        <div>
          <span class="font-semibold text-ink/80">Emitido el:</span><br/>
          <span>${escapeHtml(formattedDate)}</span>
        </div>
      </div>
    </div>

    <div class="bg-brand-pearlLight border border-line rounded-xl p-3 mb-4 text-xs">
      <div class="grid grid-cols-2 gap-x-4 gap-y-1.5">
        <div>
          <span class="text-ink/55 font-medium">Cliente:</span>
          <p class="font-semibold text-ink">${escapeHtml(isCCF ? sale.customer.businessName : (sale.customer.name || 'Consumidor Final'))}</p>
        </div>
        <div>
          <span class="text-ink/55 font-medium">${isCCF ? 'NRC:' : 'DUI / documento:'}</span>
          <p class="font-mono font-semibold text-ink">${escapeHtml(isCCF ? sale.customer.nrc : (sale.customer.docNumber || 'Sin consignar'))}</p>
        </div>
        ${isCCF ? `
          <div>
            <span class="text-ink/55 font-medium">NIT / DUI:</span>
            <p class="font-mono text-ink">${escapeHtml(sale.customer.nit || '—')}</p>
          </div>
          <div>
            <span class="text-ink/55 font-medium">Giro:</span>
            <p class="text-ink">${escapeHtml(sale.customer.giro || '—')}</p>
          </div>
          <div class="col-span-2">
            <span class="text-ink/55 font-medium">Dirección:</span>
            <p class="text-ink">${escapeHtml(sale.customer.address || 'San Miguel, El Salvador')}</p>
          </div>
        ` : ''}
      </div>
    </div>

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
              <td class="py-2 px-3 text-ink/50 text-[11px]">${escapeHtml(item.code)}</td>
              <td class="py-2 px-3 font-sans">
                <p class="font-semibold text-ink">${escapeHtml(item.name)}</p>
                <p class="text-[10px] text-ink/50">${escapeHtml(item.warranty || 'Garantía legal')}</p>
              </td>
              <td class="py-2 px-3 text-right text-ink/70">${formatCurrency(item.price)}</td>
              <td class="py-2 px-3 text-right font-semibold text-ink">${formatCurrency(item.lineBase)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>

    <div class="grid grid-cols-2 gap-4 items-start mb-4">
      <div class="p-3 bg-brand-pearlLight border border-line rounded-xl text-xs">
        <span class="text-[11px] font-semibold text-ink/60 block mb-1">Monto en letras</span>
        <p class="font-semibold text-ink text-[11px] leading-snug">${escapeHtml(amountWords)}</p>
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
        ${sale.totals.retencion1 > 0 ? `
          <div class="p-2.5 flex justify-between bg-rose-50 border-b border-line text-rose-700">
            <span class="font-sans font-medium">Retención 1%:</span>
            <span class="font-semibold">- ${formatCurrency(sale.totals.retencion1)}</span>
          </div>
        ` : ''}
        <div class="p-3 flex justify-between bg-ink text-white items-baseline">
          <span class="font-sans font-semibold text-sm">Total a pagar</span>
          <span class="font-bold text-lg font-mono">${formatCurrency(sale.totals.totalPagar)}</span>
        </div>
      </div>
    </div>

    <div class="text-[11px] text-ink/50 text-center border-t border-line pt-3 leading-relaxed">
      <p>${escapeHtml(TAX_CONFIG.COMPANY.name)} · NIT ${escapeHtml(TAX_CONFIG.COMPANY.nit)} · NRC ${escapeHtml(TAX_CONFIG.COMPANY.nrc)}</p>
      <p>Documento simulado para demostración. No es un DTE y no fue enviado a Hacienda.</p>
    </div>
  `;

  modal.classList.remove('hidden');
}

function closeVoucherModal() {
  document.getElementById('voucher-modal')?.classList.add('hidden');
  state.activeModalVoucher = null;
}

function showToast(message, type = 'info') {
  const toast = document.getElementById('toast-notification');
  const toastMsg = document.getElementById('toast-message');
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

function getProductIcon(type) {
  const icons = {
    sofa: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 11V7a2 2 0 012-2h12a2 2 0 012 2v4m-16 0a3 3 0 003 3h10a3 3 0 003-3m-16 0v7a2 2 0 002 2h1a2 2 0 002-2v-2h8v2a2 2 0 002 2h1a2 2 0 002-2v-7"></path>',
    table: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 10h18M5 10v10M19 10v10M8 10V4h8v6"></path>',
    bed: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 12l2-6h14l2 6M3 12v7a1 1 0 001 1h16a1 1 0 001-1v-7M3 12h18M6 8h4v4H6z"></path>',
    wardrobe: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 4h14v16H5zM12 4v16M9 12h.01M15 12h.01"></path>',
    fridge: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M6 3h12a1 1 0 011 1v16a1 1 0 01-1 1H6a1 1 0 01-1-1V4a1 1 0 011-1zM5 10h14M8 6v2M8 14v4"></path>',
    'washing-machine': '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 3h14v18H5zM12 17a4 4 0 100-8 4 4 0 000 8zm-4-11h.01M10 6h.01M16 6h2"></path>',
    cooker: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M5 4h14v16H5zM8 7h.01M12 7h.01M16 7h.01M8 11h8v6H8z"></path>',
    microwave: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 6h18v12H3zM6 10h8v5H6zm11-1h2M17 12h2M17 15h2"></path>',
    tv: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>',
    'tv-large': '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"></path>',
    speaker: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15.536 8.464a5 5 0 010 7.072M17.95 6.05a8 8 0 010 11.9M6 9H4a1 1 0 00-1 1v4a1 1 0 001 1h2l4 4V5L6 9z"></path>',
    ac: '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 6h18v6H3zm4 9l1 3m4-3l1 3m4-3l1 3"></path>'
  };
  const path = icons[type] || '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"></path>';
  return `<svg class="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24">${path}</svg>`;
}