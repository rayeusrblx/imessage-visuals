import React from 'react';
import { RefreshCw } from 'lucide-react';
import { COUNTRIES, generateFakePhoneNumber, getCountryByCode } from '../lib/phoneNumbers';

interface PhoneNumberPickerProps {
  countryCode: string;
  phoneNumber: string;
  onCountryChange: (code: string) => void;
  onPhoneChange: (val: string) => void;
  idPrefix?: string;
}

export const PhoneNumberPicker: React.FC<PhoneNumberPickerProps> = ({
  countryCode,
  phoneNumber,
  onCountryChange,
  onPhoneChange,
  idPrefix = 'phone-picker',
}) => {
  const activeCountry = getCountryByCode(countryCode);

  const handleCountrySelect = (nextCode: string) => {
    onCountryChange(nextCode);
    onPhoneChange(generateFakePhoneNumber(nextCode));
  };

  const handleRegenerate = () => {
    onPhoneChange(generateFakePhoneNumber(countryCode));
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#161618]">
      <div className="border-b border-white/[0.08] px-3.5 py-2.5">
        <label htmlFor={`${idPrefix}-country`} className="block text-[11px] font-medium text-[#8E8E93]">
          Country
        </label>
        <div className="mt-1 flex items-center">
          <select
            id={`${idPrefix}-country`}
            value={countryCode}
            onChange={(e) => handleCountrySelect(e.target.value)}
            className="w-full bg-transparent text-[15px] text-white focus:outline-none"
          >
            {COUNTRIES.map((c) => (
              <option key={c.code} value={c.code} className="bg-[#161618] text-white">
                {c.flag} {c.name} ({c.dialCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="px-3.5 py-2.5">
        <div className="flex items-center justify-between">
          <label htmlFor={`${idPrefix}-number`} className="text-[11px] font-medium text-[#8E8E93]">
            Virtual Phone Number
          </label>
          <button
            type="button"
            onClick={handleRegenerate}
            className="flex items-center gap-1 text-[11px] font-medium text-[#0A84FF] active:opacity-70"
          >
            <RefreshCw className="h-3 w-3" />
            <span>New</span>
          </button>
        </div>
        <input
          id={`${idPrefix}-number`}
          type="text"
          inputMode="tel"
          value={phoneNumber}
          onChange={(e) => onPhoneChange(e.target.value)}
          maxLength={32}
          placeholder={`${activeCountry.dialCode} ...`}
          className="mt-1 w-full bg-transparent text-[16px] font-semibold tracking-wide text-white placeholder-[#636366] tabular-nums focus:outline-none"
        />
      </div>
    </div>
  );
};
