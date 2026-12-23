/**
 * Shared real card format, ISO/IEC 7812 Luhn checksum, expiry, and BIN/network validator.
 * Never logs or persists full 16-digit PANs or CVVs.
 */

export type CardNetwork = 'UZCARD' | 'HUMO' | 'VISA' | 'MASTERCARD' | 'UNIONPAY' | 'UNKNOWN';

export interface CardValidationResult {
  valid: boolean;
  network: CardNetwork;
  bankHint: string;
  last4: string;
  masked: string;
  expiry: string;
  luhnPassed: boolean;
  error?: string;
}

const DUMMY_PATTERNS = new Set([
  '0000000000000000',
  '1111111111111111',
  '2222222222222222',
  '3333333333333333',
  '4444444444444444',
  '5555555555555555',
  '6666666666666666',
  '7777777777777777',
  '8888888888888888',
  '9999999999999999',
  '1234567890123456',
  '1234123412341234',
  '8600000000000000',
  '8600123456789012',
  '9860000000000000',
  '9860123456789012',
]);

export function luhnCheck(digits: string): boolean {
  if (!/^\d{16}$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48;
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function detectCardNetwork(digits: string): { network: CardNetwork; bankHint: string } {
  // Uzbekistan Uzcard prefixes
  if (digits.startsWith('8600') || digits.startsWith('5614') || digits.startsWith('6262')) {
    const p6 = digits.slice(0, 6);
    if (p6.startsWith('860006')) return { network: 'UZCARD', bankHint: 'Xalq banki' };
    if (p6.startsWith('860012')) return { network: 'UZCARD', bankHint: 'O‘zmilliybank (NBU)' };
    if (p6.startsWith('860013')) return { network: 'UZCARD', bankHint: 'Agrobank' };
    if (p6.startsWith('860014')) return { network: 'UZCARD', bankHint: 'O‘zsanoatqurilishbank (SQB)' };
    if (p6.startsWith('860031')) return { network: 'UZCARD', bankHint: 'Asakabank' };
    if (p6.startsWith('860033')) return { network: 'UZCARD', bankHint: 'Ipoteka-bank' };
    if (p6.startsWith('860049')) return { network: 'UZCARD', bankHint: 'Kapitalbank' };
    if (p6.startsWith('860051')) return { network: 'UZCARD', bankHint: 'Hamkorbank' };
    if (p6.startsWith('860053')) return { network: 'UZCARD', bankHint: 'Ipak Yo‘li Banki' };
    if (p6.startsWith('860057')) return { network: 'UZCARD', bankHint: 'Anorbank / Tenge' };
    if (p6.startsWith('5614')) return { network: 'UZCARD', bankHint: 'Uzcard Duo' };
    if (p6.startsWith('6262')) return { network: 'UZCARD', bankHint: 'Uzcard UnionPay' };
    return { network: 'UZCARD', bankHint: 'Uzcard (O‘zbekiston)' };
  }

  // Uzbekistan Humo prefix
  if (digits.startsWith('9860')) {
    const p6 = digits.slice(0, 6);
    if (p6.startsWith('986001')) return { network: 'HUMO', bankHint: 'Agrobank (Humo)' };
    if (p6.startsWith('986002')) return { network: 'HUMO', bankHint: 'Ipoteka-bank (Humo)' };
    if (p6.startsWith('986003')) return { network: 'HUMO', bankHint: 'NBU (Humo)' };
    if (p6.startsWith('986004')) return { network: 'HUMO', bankHint: 'Xalq banki (Humo)' };
    if (p6.startsWith('986006')) return { network: 'HUMO', bankHint: 'SQB (Humo)' };
    if (p6.startsWith('986008')) return { network: 'HUMO', bankHint: 'Asakabank (Humo)' };
    if (p6.startsWith('986009')) return { network: 'HUMO', bankHint: 'Hamkorbank (Humo)' };
    if (p6.startsWith('986016')) return { network: 'HUMO', bankHint: 'Kapitalbank (Humo)' };
    if (p6.startsWith('986035')) return { network: 'HUMO', bankHint: 'TBC Bank (Humo)' };
    if (p6.startsWith('986060')) return { network: 'HUMO', bankHint: 'Anorbank (Humo)' };
    return { network: 'HUMO', bankHint: 'Humo (O‘zbekiston)' };
  }

  // International Visa
  if (digits.startsWith('4')) {
    return { network: 'VISA', bankHint: 'Visa' };
  }

  // International Mastercard (51-55 or 2221-2720)
  const p2 = Number(digits.slice(0, 2));
  const p4 = Number(digits.slice(0, 4));
  if ((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720)) {
    return { network: 'MASTERCARD', bankHint: 'Mastercard' };
  }

  // UnionPay
  if (digits.startsWith('62')) {
    return { network: 'UNIONPAY', bankHint: 'UnionPay' };
  }

  return { network: 'UNKNOWN', bankHint: '' };
}

export function isCardExpiryActive(expiry: string): { ok: boolean; error?: string } {
  const clean = expiry.trim();
  const match = /^(0[1-9]|1[0-2])\/([0-9]{2})$/.exec(clean);
  if (!match) {
    return { ok: false, error: 'Yaroqlilik muddati MM/YY formatida bo‘lishi kerak (masalan: 08/28).' };
  }
  const month = Number(match[1]);
  const year = 2000 + Number(match[2]);
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;

  if (year < curYear || (year === curYear && month < curMonth)) {
    return { ok: false, error: 'Karta yaroqlilik muddati tugagan! Amaldagi karta kiriting.' };
  }
  if (year > curYear + 15) {
    return { ok: false, error: 'Bunday karta topilmadi! Yaroqlilik yili noto‘g‘ri.' };
  }
  return { ok: true };
}

export function validateRealCard(rawNumber: string, expiry: string): CardValidationResult {
  const digits = rawNumber.replace(/\D/g, '');
  const cleanExpiry = expiry.trim();

  if (digits.length !== 16) {
    return {
      valid: false,
      network: 'UNKNOWN',
      bankHint: '',
      last4: '',
      masked: '',
      expiry: cleanExpiry,
      luhnPassed: false,
      error: 'Bunday karta topilmadi! Karta raqami to‘liq 16 ta raqamdan iborat bo‘lishi kerak.',
    };
  }

  if (DUMMY_PATTERNS.has(digits) || /^(\d)\1{15}$/.test(digits)) {
    return {
      valid: false,
      network: 'UNKNOWN',
      bankHint: '',
      last4: '',
      masked: '',
      expiry: cleanExpiry,
      luhnPassed: false,
      error: 'Bunday karta topilmadi! Iltimos, haqiqiy ishlaydigan karta raqamini kiriting.',
    };
  }

  const { network, bankHint } = detectCardNetwork(digits);
  if (network === 'UNKNOWN') {
    return {
      valid: false,
      network: 'UNKNOWN',
      bankHint: '',
      last4: '',
      masked: '',
      expiry: cleanExpiry,
      luhnPassed: false,
      error: 'Bunday karta topilmadi! Uzcard (8600/5614), Humo (9860), Visa (4...) yoki Mastercard kiriting.',
    };
  }

  const luhnPassed = luhnCheck(digits);
  if (!luhnPassed) {
    return {
      valid: false,
      network,
      bankHint,
      last4: '',
      masked: '',
      expiry: cleanExpiry,
      luhnPassed: false,
      error: 'Bunday karta topilmadi! Karta raqamida xato bor (nazorat raqami mos kelmadi).',
    };
  }

  const expCheck = isCardExpiryActive(cleanExpiry);
  if (!expCheck.ok) {
    return {
      valid: false,
      network,
      bankHint,
      last4: digits.slice(-4),
      masked: `•••• •••• •••• ${digits.slice(-4)}`,
      expiry: cleanExpiry,
      luhnPassed: true,
      error: expCheck.error,
    };
  }

  const last4 = digits.slice(-4);
  return {
    valid: true,
    network,
    bankHint,
    last4,
    masked: `•••• •••• •••• ${last4}`,
    expiry: cleanExpiry,
    luhnPassed: true,
  };
}
