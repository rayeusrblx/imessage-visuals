export interface CountryPhoneSpec {
  code: string;
  name: string;
  flag: string;
  dialCode: string;
  /** X represents a random digit */
  pattern: string;
}

export const COUNTRIES: CountryPhoneSpec[] = [
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', dialCode: '+44', pattern: '7700 9XXXXX' },
  { code: 'US', name: 'United States', flag: '🇺🇸', dialCode: '+1', pattern: '(555) XXX-XXXX' },
  { code: 'RU', name: 'Russia', flag: '🇷🇺', dialCode: '+7', pattern: '999 XXX-XX-XX' },
  { code: 'BR', name: 'Brazil', flag: '🇧🇷', dialCode: '+55', pattern: '11 9XXXX-XXXX' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', dialCode: '+1', pattern: '(416) 555-XXXX' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', dialCode: '+49', pattern: '151 XXXXXXXX' },
  { code: 'FR', name: 'France', flag: '🇫🇷', dialCode: '+33', pattern: '6 XX XX XX XX' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸', dialCode: '+34', pattern: '6XX XXX XXX' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹', dialCode: '+39', pattern: '3XX XXX XXXX' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺', dialCode: '+61', pattern: '4XX XXX XXX' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵', dialCode: '+81', pattern: '90-XXXX-XXXX' },
  { code: 'KR', name: 'South Korea', flag: '🇰🇷', dialCode: '+82', pattern: '10-XXXX-XXXX' },
  { code: 'IN', name: 'India', flag: '🇮🇳', dialCode: '+91', pattern: '98XXX XXXXX' },
  { code: 'MX', name: 'Mexico', flag: '🇲🇽', dialCode: '+52', pattern: '55 XXXX XXXX' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱', dialCode: '+31', pattern: '6 XXXXXXXX' },
  { code: 'SE', name: 'Sweden', flag: '🇸🇪', dialCode: '+46', pattern: '70-XXX XX XX' },
  { code: 'TR', name: 'Turkey', flag: '🇹🇷', dialCode: '+90', pattern: '5XX XXX XXXX' },
  { code: 'PL', name: 'Poland', flag: '🇵🇱', dialCode: '+48', pattern: '5XX XXX XXX' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷', dialCode: '+54', pattern: '9 11 XXXX-XXXX' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦', dialCode: '+27', pattern: '72 XXX XXXX' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹', dialCode: '+351', pattern: '91X XXX XXX' },
  { code: 'IE', name: 'Ireland', flag: '🇮🇪', dialCode: '+353', pattern: '85 XXX XXXX' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', dialCode: '+234', pattern: '803 XXX XXXX' },
  { code: 'PH', name: 'Philippines', flag: '🇵🇭', dialCode: '+63', pattern: '917 XXX XXXX' },
];

export function getCountryByCode(code?: string | null): CountryPhoneSpec {
  return COUNTRIES.find((c) => c.code === code) || COUNTRIES[0];
}

function randomDigit(): string {
  const arr = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(arr);
    return String(arr[0] % 10);
  }
  return String(Math.floor(Math.random() * 10));
}

export function generateFakePhoneNumber(countryCode: string): string {
  const spec = getCountryByCode(countryCode);
  const local = spec.pattern.replace(/X/g, () => randomDigit());
  return `${spec.dialCode} ${local}`;
}

/**
 * Normalizes any phone number into a canonical lookup key like "+447700912345".
 * Returns empty string if invalid.
 */
export function normalizePhoneKey(raw: string, fallbackDialCode?: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';

  let full = hasPlus ? `+${digits}` : '';
  if (!full) {
    if (fallbackDialCode) {
      const dialDigits = fallbackDialCode.replace(/\D/g, '');
      if (digits.startsWith(dialDigits) && digits.length >= dialDigits.length + 6) {
        full = `+${digits}`;
      } else {
        full = `+${dialDigits}${digits}`;
      }
    } else {
      full = `+${digits}`;
    }
  }

  if (!/^\+[0-9]{7,18}$/.test(full)) return '';
  return full;
}
