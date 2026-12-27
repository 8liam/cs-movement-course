import { NARROW, SHOWN_PLACES } from './field.config';

/** How wide a number is, in digits. */
function widthOf(text: string): number {
  const digits = text.replaceAll(/\D/g, '').length;
  return digits + (text.includes('.') ? NARROW.point : 0) + (text.startsWith('-') ? NARROW.minus : 0);
}

/** A number with as many decimals as fit into so many digits. What is in front of the point always stays. */
export function shortNumber(value: number, digits: number): string {
  for (let places = SHOWN_PLACES; ; places--) {
    const text = String(Number(value.toFixed(places)) + 0);
    if (places === 0 || widthOf(text) <= digits) return text;
  }
}
