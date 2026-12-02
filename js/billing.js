/**
 * Motor Fiscal y de Facturación — Perla de Oriente (empresa individual)
 * Normativa Tributaria: IVA 13% y Retención 1% Gran Contribuyente (El Salvador)
 */

export const TAX_CONFIG = {
  IVA_RATE: 0.13,
  RETENTION_RATE: 0.01,
  MIN_RETENTION_BASE: 100.00,
  ISSS_LABOR: 0.03,
  AFP_LABOR: 0.0725,
  ISSS_PATRONAL: 0.075,
  AFP_PATRONAL: 0.0875,
  PAGO_A_CUENTA_RATE: 0.0175,
  COMPANY: {
    name: 'Perla de Oriente',
    legalName: 'Perla de Oriente',
    tradeName: 'Perla de Oriente — Muebles y electrodomésticos',
    nit: '0614-180726-101-5',
    nrc: '254321-0',
    owner: 'Propietario',
    accountant: 'Contador',
    currencyLegend: 'Expresado en dólares de los Estados Unidos de Norteamérica',
    giro: 'Venta al por mayor y menor de muebles, artículos y electrodomésticos para el hogar',
    address: 'Av. Roosevelt Sur #402, San Miguel, El Salvador',
    phone: '+503 2661-8900',
    email: 'facturacion@perlaoriente.com.sv',
    branch: 'Casa Matriz San Miguel - Terminal POS 01'
  }
};

const MONTHS_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

export function formatLongDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(isoDate || ''));
  if (!match) return '';
  return `${Number(match[3])} de ${MONTHS_ES[Number(match[2]) - 1]} de ${match[1]}`;
}

/** Encabezado único de los estados financieros. */
export function statementHeading(title, period = {}) {
  const company = TAX_CONFIG.COMPANY;
  const from = formatLongDate(period.start);
  const to = formatLongDate(period.end);
  const range = from && to ? `Por el período comprendido del ${from} al ${to}` : 'Por el período en curso';
  return {
    company: company.name,
    nit: company.nit,
    nrc: company.nrc,
    title,
    range,
    currency: company.currencyLegend,
    owner: company.owner,
    accountant: company.accountant
  };
}

// --- Validadores de identificación (El Salvador) ---
const onlyDigits = (value = '') => String(value).replace(/\D/g, '');

/** DUI: 9 dígitos (8 + verificador módulo 10). */
export function isValidDui(value) {
  const d = onlyDigits(value);
  if (d.length !== 9) return false;
  const weights = [9, 8, 7, 6, 5, 4, 3, 2];
  const sum = weights.reduce((acc, w, i) => acc + Number(d[i]) * w, 0);
  return (10 - (sum % 10)) % 10 === Number(d[8]);
}

/** NIT: 14 dígitos, o DUI de 9 dígitos homologado para personas naturales. */
export function isValidNit(value) {
  const d = onlyDigits(value);
  return d.length === 14 ? /^\d{14}$/.test(d) : isValidDui(d);
}

/** NRC: de 1 a 8 dígitos. */
export function isValidNrc(value) {
  const d = onlyDigits(value);
  return d.length >= 1 && d.length <= 8;
}

/** Número de documento de compra: obligatorio, con dígitos y separadores (ej. 001-021-45). */
export function isValidDocumentNumber(value) {
  const text = String(value || '').trim();
  return /^[A-Za-z0-9][A-Za-z0-9\-/]{2,29}$/.test(text) && /\d/.test(text);
}

/**
 * Parte un precio que ya trae IVA incluido.
 * Base = precio / 1.13; débito fiscal = precio − base.
 */
export function splitPriceIncludingIva(grossAmount) {
  const total = roundCurrency(grossAmount);
  const base = roundCurrency(total / (1 + TAX_CONFIG.IVA_RATE));
  const iva = roundCurrency(total - base);
  return { base, iva, total };
}

/**
 * Calcula totales fiscales del carrito.
 * Crédito fiscal: el precio de catálogo es base gravada y el IVA se suma.
 * Consumidor final (priceIncludesIva): el precio al público ya incluye IVA
 * y se divide entre 1.13 para obtener la base y el débito fiscal.
 * Retención 1% = Base Gravada * 0.01 (sólo si Base >= $100 y el cliente es gran contribuyente).
 * Total a pagar = base + IVA − retención.
 */
export function calculateInvoiceTotals(items, applyRetention = false, options = {}) {
  const priceIncludesIva = Boolean(options.priceIncludesIva);
  let baseGravada = 0;
  let ivaFromLines = 0;

  const itemDetails = items.map(item => {
    let lineBase;
    let lineIva;
    let lineTotal;

    if (priceIncludesIva) {
      const split = splitPriceIncludingIva(item.price * item.quantity);
      lineBase = split.base;
      lineIva = split.iva;
      lineTotal = split.total;
    } else {
      lineBase = roundCurrency(item.price * item.quantity);
      lineIva = roundCurrency(lineBase * TAX_CONFIG.IVA_RATE);
      lineTotal = roundCurrency(lineBase + lineIva);
    }

    baseGravada = roundCurrency(baseGravada + lineBase);
    ivaFromLines = roundCurrency(ivaFromLines + lineIva);

    return {
      ...item,
      lineBase,
      lineIva,
      lineTotal
    };
  });

  const ivaDebito = priceIncludesIva ? ivaFromLines : roundCurrency(baseGravada * TAX_CONFIG.IVA_RATE);
  const subtotalConIva = roundCurrency(baseGravada + ivaDebito);

  const retentionEligible = applyRetention && baseGravada >= TAX_CONFIG.MIN_RETENTION_BASE;
  const retencion1 = retentionEligible ? roundCurrency(baseGravada * TAX_CONFIG.RETENTION_RATE) : 0;
  const totalPagar = roundCurrency(subtotalConIva - retencion1);

  return {
    items: itemDetails,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    baseGravada,
    ivaDebito,
    subtotalConIva,
    applyRetention,
    retentionEligible,
    retencion1,
    totalPagar
  };
}

/**
 * Redondeo financiero exacto a 2 decimales para evitar desfasajes en partida doble
 */
export function roundCurrency(num) {
  return Number(Math.round(Number(num + 'e+2')) + 'e-2');
}

/**
 * Formatea monto en USD estándar contable ($1,234.56)
 */
export function formatCurrency(amount) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(amount || 0);
}

/**
 * Genera correlativo fiscal formateado
 */
export function generateVoucherNumber(docType, sequenceNumber) {
  const tipoDte = docType === 'CCF' ? '03' : '01';
  const correlativo = String(sequenceNumber).padStart(15, '0');
  return `DTE-${tipoDte}-M001P001-${correlativo}`;
}

/**
 * Genera UUID simulado para Sello de Recepción / Código de Generación DTE
 */
export function generateDTEUUID() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().toUpperCase();
  }
  // Fallback solo para entornos sin crypto.randomUUID.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16).toUpperCase();
  });
}

/**
 * Valida los datos del cliente según el tipo de comprobante
 */
export function validateCustomerData(docType, customer) {
  const errors = [];

  if (docType === 'CCF') {
    if (!customer.businessName || !customer.businessName.trim()) {
      errors.push('La Razón Social o Nombre Comercial es obligatorio para Crédito Fiscal.');
    }
    if (!customer.nrc || !customer.nrc.trim()) {
      errors.push('El NRC (N° de Registro de Contribuyente) es obligatorio para Crédito Fiscal.');
    } else if (!isValidNrc(customer.nrc)) {
      errors.push('El NRC debe tener entre 1 y 8 dígitos numéricos.');
    } else {
      customer.nrc = onlyDigits(customer.nrc);
    }
    if (!customer.nit || !customer.nit.trim()) {
      errors.push('El NIT o DUI del contribuyente es obligatorio para Crédito Fiscal.');
    } else if (!isValidNit(customer.nit)) {
      errors.push('El NIT debe tener 14 dígitos o ser un DUI válido de 9 dígitos.');
    } else {
      customer.nit = onlyDigits(customer.nit);
    }
    if (!customer.giro || !customer.giro.trim()) {
      errors.push('El Giro comercial o actividad económica es obligatorio para Crédito Fiscal.');
    }
  } else {
    // Factura Consumidor Final
    if (!customer.name || !customer.name.trim()) {
      customer.name = 'Cliente Mostrador / Consumidor Final';
    }
    if (customer.docNumber && customer.docNumber.trim()) {
      const cleanDoc = onlyDigits(customer.docNumber);
      if (!isValidDui(cleanDoc)) {
        errors.push('El DUI del cliente debe tener 9 dígitos y un dígito verificador válido.');
      } else {
        customer.docNumber = cleanDoc;
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitizedCustomer: customer
  };
}

/**
 * Convierte montos numéricos a texto formal para comprobantes fiscales
 */
export function numberToWords(amount) {
  const [whole, cents = '00'] = roundCurrency(amount).toFixed(2).split('.');
  const integerPart = Number(whole);
  const decimalPart = Number(cents);
  const centsStr = `${String(decimalPart).padStart(2, '0')}/100 USD`;

  const words = convertIntegerToWords(integerPart);
  const dollarWord = integerPart === 1 ? 'DÓLAR' : 'DÓLARES';
  return `${words} ${dollarWord} CON ${centsStr}`.toUpperCase();
}

function convertIntegerToWords(n) {
  if (n === 0) return 'CERO';

  const units = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
  const teens = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISÉIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
  const tens = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
  const hundreds = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

  function readGroup(num) {
    let output = '';
    const h = Math.floor(num / 100);
    const remainder = num % 100;
    const t = Math.floor(remainder / 10);
    const u = remainder % 10;

    if (num === 100) return 'CIEN';
    if (h > 0) output += hundreds[h] + ' ';

    if (remainder >= 10 && remainder <= 19) {
      output += teens[remainder - 10];
    } else if (remainder === 20) {
      output += 'VEINTE';
    } else if (remainder > 20 && remainder < 30) {
      output += 'VEINTI' + units[u];
    } else {
      if (t > 2) output += tens[t] + (u > 0 ? ' Y ' : '');
      if (u > 0 && t !== 1) output += units[u];
    }
    return output.trim();
  }

  if (n < 1000) return readGroup(n);
  if (n < 1000000) {
    const thousands = Math.floor(n / 1000);
    const rest = n % 1000;
    const thPrefix = thousands === 1 ? 'MIL' : `${readGroup(thousands)} MIL`;
    return rest === 0 ? thPrefix : `${thPrefix} ${readGroup(rest)}`;
  }

  const millions = Math.floor(n / 1000000);
  const restMillions = n % 1000000;
  const mPrefix = millions === 1 ? 'UN MILLÓN' : `${readGroup(millions)} MILLONES`;
  return restMillions === 0 ? mPrefix : `${mPrefix} ${convertIntegerToWords(restMillions)}`;
}

