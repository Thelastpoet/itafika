/** Reads a Kenyan number written in any common way, such as "+254 722 000 000", as "0722000000". */
export function phoneNumber(text: string): string | null {
  const phone = text.replace(/[\s()-]/g, "").replace(/^\+?254/, "0");
  return /^0\d{9}$/.test(phone) ? phone : null;
}
