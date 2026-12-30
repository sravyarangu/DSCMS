export function normalizeMasterDisplay(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeMasterValue(value) {
  return normalizeMasterDisplay(value).toLocaleLowerCase('en-US');
}
