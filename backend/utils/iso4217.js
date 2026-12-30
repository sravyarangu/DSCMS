const ISO_4217_CODES = new Set(Intl.supportedValuesOf('currency'));

export function isIso4217CurrencyCode(value) {
  return typeof value === 'string'
    && /^[A-Z]{3}$/.test(value)
    && ISO_4217_CODES.has(value);
}
