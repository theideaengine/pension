/** Keeps a figure inside what its Decimal(precision, scale) column can hold, so a huge ratio cannot make the save fail. */
export function capDecimal(value: number, precision: number, scale: number): number {
  const max = (10 ** precision - 1) / 10 ** scale;
  return Math.min(max, Math.max(-max, value));
}
