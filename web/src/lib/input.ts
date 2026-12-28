/** A mistake the user can fix. Its message is safe to show on screen. */
export class InputError extends Error {}

export function required(value: string, label: string, max = 100): string {
  const text = value.trim();
  if (!text) throw new InputError(`${label} is required.`);
  if (text.length > max) throw new InputError(`${label} is too long.`);
  return text;
}

export function emailAddress(value: string): string {
  const email = required(value, "Email", 200);
  if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new InputError("Enter a valid email address.");
  return email;
}

export function walletAddress(value: string): string {
  const wallet = value.trim().toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(wallet) || /^0x0+$/.test(wallet)) {
    throw new InputError("Wallet address must be 0x followed by 40 letters or digits.");
  }
  return wallet;
}

/** A positive whole number that fits a database ID or a coin amount. */
export function wholeNumber(value: string, label: string): number {
  const number = /^\d{1,9}$/.test(value.trim()) ? Number(value) : 0;
  if (number < 1) throw new InputError(`${label} must be a whole number of 1 or more.`);
  return number;
}
