import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Copy, Image as ImageIcon, LogOut, Phone, Trash2 } from 'lucide-react';
import { LIMITS } from '../lib/firebase';
import {
  assignVirtualPhoneToProfile,
  sanitizeUsername,
  updateUserProfile,
} from '../lib/firestoreService';
import { generateFakePhoneNumber, getCountryByCode } from '../lib/phoneNumbers';
import { UserProfile } from '../types';
import { Avatar } from './Avatar';
import { ImageCropperModal } from './ImageCropperModal';
import { PhoneNumberPicker } from './PhoneNumberPicker';

interface AccountViewProps {
  profile: UserProfile;
  onProfileSaved: (next: UserProfile) => void;
  onSignOut: () => Promise<void>;
}

/** Resize/center-crop uploaded banner cleanly into a compact JPEG data URL */
async function compressBannerImage(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read banner image.'));
    };
    reader.onerror = () => reject(new Error('Could not read banner image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image file.'));
    image.src = dataUrl;
  });

  const targetW = 480;
  const targetH = 160;
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not process banner image.');

  const scale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
  const drawW = img.naturalWidth * scale;
  const drawH = img.naturalHeight * scale;
  const drawX = (targetW - drawW) / 2;
  const drawY = (targetH - drawH) / 2;

  ctx.fillStyle = '#000000';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  let quality = 0.78;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > LIMITS.BANNER_MAX_LEN && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}

export const AccountView: React.FC<AccountViewProps> = ({
  profile,
  onProfileSaved,
  onSignOut,
}) => {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [username, setUsername] = useState(profile.username);
  const [description, setDescription] = useState(profile.description);
  const [pfpUrl, setPfpUrl] = useState(profile.pfpUrl);
  const [bannerUrl, setBannerUrl] = useState(profile.bannerUrl);

  const [cropSource, setCropSource] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Virtual phone number state
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [editingPhone, setEditingPhone] = useState(false);
  const [editCountry, setEditCountry] = useState(profile.phoneCountry || 'GB');
  const [editPhone, setEditPhone] = useState(
    profile.phoneNumber || generateFakePhoneNumber(profile.phoneCountry || 'GB')
  );
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const pfpInputRef = useRef<HTMLInputElement | null>(null);
  const bannerInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setDisplayName(profile.displayName);
    setUsername(profile.username);
    setDescription(profile.description);
    setPfpUrl(profile.pfpUrl);
    setBannerUrl(profile.bannerUrl);
  }, [profile]);

  const phoneCountrySpec = getCountryByCode(profile.phoneCountry || 'GB');

  const handleCopyPhone = async () => {
    if (!profile.phoneNumber) return;
    try {
      await navigator.clipboard.writeText(profile.phoneNumber);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      setPhoneMsg({ type: 'err', text: 'Could not copy number.' });
    }
  };

  const handleOpenPhoneEditor = () => {
    const startCountry = profile.phoneCountry || 'GB';
    setEditCountry(startCountry);
    setEditPhone(profile.phoneNumber || generateFakePhoneNumber(startCountry));
    setPhoneMsg(null);
    setEditingPhone(true);
  };

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setPhoneMsg(null);
    setSavingPhone(true);
    try {
      const claimed = await assignVirtualPhoneToProfile(profile, editCountry, editPhone);
      onProfileSaved({
        ...profile,
        phoneNumber: claimed.phoneNumber,
        phoneKey: claimed.phoneKey,
        phoneCountry: claimed.phoneCountry,
      });
      setEditingPhone(false);
      setPhoneMsg({ type: 'ok', text: 'Virtual number updated.' });
    } catch (err) {
      setPhoneMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update virtual number.',
      });
    } finally {
      setSavingPhone(false);
    }
  };

  const handlePfpPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropSource(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleBannerPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatusMsg(null);
    try {
      const compressed = await compressBannerImage(file);
      setBannerUrl(compressed);
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update banner.',
      });
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setSaving(true);
    try {
      const cleanUser = sanitizeUsername(username);
      const cleanName = displayName.trim();
      const cleanDesc = description.trim();
      await updateUserProfile(profile, {
        displayName: cleanName,
        username: cleanUser,
        pfpUrl,
        bannerUrl,
        description: cleanDesc,
      });
      onProfileSaved({
        ...profile,
        displayName: cleanName,
        username: cleanUser,
        pfpUrl,
        bannerUrl,
        description: cleanDesc,
      });
      setUsername(cleanUser);
      setStatusMsg({ type: 'ok', text: 'Profile saved.' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save changes.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex h-full flex-col bg-black text-white">
      <header className="flex h-[56px] shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#161618]/95 px-4 backdrop-blur-xl">
        <div className="w-16" />
        <h1 className="text-[17px] font-semibold tracking-tight">Account</h1>
        <button
          type="button"
          onClick={() => void onSignOut()}
          className="flex w-16 items-center justify-end gap-1 text-[13px] font-medium text-[#FF453A] active:opacity-70"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign out</span>
        </button>
      </header>

      <main className="no-scrollbar flex-1 overflow-y-auto pb-8">
        {/* Live Banner + Overlapping PFP Card */}
        <div className="relative">
          <div className="relative h-[132px] w-full overflow-hidden bg-gradient-to-br from-[#1B2B4A] via-[#131823] to-[#0B0B0D]">
            {bannerUrl && (
              <img
                src={bannerUrl}
                alt="Profile banner"
                className="h-full w-full object-cover"
              />
            )}
            <div className="absolute right-3 bottom-2.5 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[12px] font-medium text-white backdrop-blur-md active:opacity-75"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                <span>{bannerUrl ? 'Change Banner' : 'Add Banner'}</span>
              </button>
              {bannerUrl && (
                <button
                  type="button"
                  onClick={() => setBannerUrl('')}
                  aria-label="Remove banner"
                  className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-[#FF453A] backdrop-blur-md"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <input
              ref={bannerInputRef}
              type="file"
              accept="image/*"
              onChange={handleBannerPick}
              className="hidden"
            />
          </div>

          <div className="-mt-10 flex flex-col items-center px-4 text-center">
            <button
              type="button"
              onClick={() => pfpInputRef.current?.click()}
              aria-label="Change profile picture"
              className="group relative rounded-full"
            >
              <Avatar
                src={pfpUrl}
                name={displayName || profile.displayName}
                size="xl"
                className="ring-4 ring-black"
              />
              <span className="absolute right-0 bottom-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-black bg-[#0A84FF] text-white">
                <Camera className="h-3.5 w-3.5" />
              </span>
            </button>
            <input
              ref={pfpInputRef}
              type="file"
              accept="image/*"
              onChange={handlePfpPick}
              className="hidden"
            />

            <h2 className="mt-2.5 text-[20px] font-bold tracking-tight text-white">
              {displayName.trim() || profile.displayName}
            </h2>
            <p className="text-[13.5px] text-[#8E8E93]">
              @{sanitizeUsername(username) || profile.username}
            </p>
            {description.trim() && (
              <p className="mt-2 max-w-[300px] text-[13.5px] leading-snug text-[#D1D1D6]">
                {description.trim()}
              </p>
            )}
          </div>
        </div>

        {/* Virtual Phone Number card */}
        <section className="mt-5 px-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#161618] p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#8E8E93]">
                  <Phone className="h-3.5 w-3.5 text-[#0A84FF]" />
                  <span>Your Virtual Number</span>
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[19px] leading-none" aria-hidden="true">
                    {phoneCountrySpec.flag}
                  </span>
                  <span className="truncate text-[17px] font-semibold tracking-wide text-white tabular-nums">
                    {profile.phoneNumber || 'Not set'}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] text-[#8E8E93]">
                  {phoneCountrySpec.name} — friends can only add you using this number.
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {profile.phoneNumber && (
                  <button
                    type="button"
                    onClick={() => void handleCopyPhone()}
                    aria-label="Copy virtual number"
                    className="flex h-8 items-center gap-1 rounded-lg bg-[#2C2C2E] px-2.5 text-[12px] font-medium text-white active:opacity-75"
                  >
                    {copiedPhone ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#30D158]" />
                        <span className="text-[#30D158]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-[#0A84FF]" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {!editingPhone ? (
              <button
                type="button"
                onClick={handleOpenPhoneEditor}
                className="mt-3 w-full rounded-xl bg-white/[0.06] py-2 text-[13px] font-medium text-[#0A84FF] active:opacity-75"
              >
                Change Number
              </button>
            ) : (
              <form onSubmit={handleSavePhone} className="mt-3 space-y-2.5 border-t border-white/[0.08] pt-3">
                <PhoneNumberPicker
                  idPrefix="account-phone"
                  countryCode={editCountry}
                  phoneNumber={editPhone}
                  onCountryChange={setEditCountry}
                  onPhoneChange={setEditPhone}
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPhone(false);
                      setPhoneMsg(null);
                    }}
                    className="h-9 flex-1 rounded-xl bg-[#2C2C2E] text-[13px] font-medium text-white active:opacity-75"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingPhone}
                    className="h-9 flex-1 rounded-xl bg-[#1C85FF] text-[13px] font-semibold text-white active:opacity-80 disabled:opacity-50"
                  >
                    {savingPhone ? 'Saving...' : 'Save Number'}
                  </button>
                </div>
              </form>
            )}

            {phoneMsg && (
              <p
                className={`mt-2 text-center text-[12px] ${
                  phoneMsg.type === 'ok' ? 'text-[#30D158]' : 'text-[#FF453A]'
                }`}
              >
                {phoneMsg.text}
              </p>
            )}
          </div>
        </section>

        {/* Editable profile fields */}
        <form onSubmit={handleSave} className="mt-4 space-y-4 px-4">
          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#161618]">
            <div className="border-b border-white/[0.08] px-4 py-2.5">
              <label htmlFor="acc-display-name" className="block text-[11.5px] font-medium text-[#8E8E93]">
                Display User
              </label>
              <input
                id="acc-display-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                placeholder="Your display name"
                className="mt-1 w-full bg-transparent text-[15.5px] text-white placeholder-[#636366] focus:outline-none"
              />
            </div>

            <div className="border-b border-white/[0.08] px-4 py-2.5">
              <label htmlFor="acc-username" className="block text-[11.5px] font-medium text-[#8E8E93]">
                Bottom User (@username)
              </label>
              <div className="mt-1 flex items-center">
                <span className="text-[15.5px] text-[#8E8E93]">@</span>
                <input
                  id="acc-username"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(sanitizeUsername(e.target.value))}
                  maxLength={LIMITS.USERNAME_MAX}
                  placeholder="username"
                  className="ml-0.5 w-full bg-transparent text-[15.5px] text-white placeholder-[#636366] focus:outline-none"
                />
              </div>
            </div>

            <div className="px-4 py-2.5">
              <div className="flex items-center justify-between">
                <label htmlFor="acc-description" className="text-[11.5px] font-medium text-[#8E8E93]">
                  Description
                </label>
                <span className="text-[11px] text-[#6E6E73] tabular-nums">
                  {description.length}/{LIMITS.DESCRIPTION_MAX}
                </span>
              </div>
              <textarea
                id="acc-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={LIMITS.DESCRIPTION_MAX}
                placeholder="Add a short bio..."
                className="mt-1 w-full resize-none bg-transparent text-[15px] leading-snug text-white placeholder-[#636366] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => pfpInputRef.current?.click()}
              className="flex-1 rounded-xl bg-[#1C1C1E] py-2.5 text-[13.5px] font-medium text-[#0A84FF] active:opacity-75"
            >
              Change PFP (Crop)
            </button>
            {pfpUrl && (
              <button
                type="button"
                onClick={() => setPfpUrl('')}
                className="rounded-xl bg-[#1C1C1E] px-4 py-2.5 text-[13.5px] font-medium text-[#FF453A] active:opacity-75"
              >
                Remove
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="h-12 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>

          {statusMsg && (
            <p
              className={`text-center text-[13px] ${
                statusMsg.type === 'ok' ? 'text-[#30D158]' : 'text-[#FF453A]'
              }`}
            >
              {statusMsg.text}
            </p>
          )}
        </form>
      </main>

      {/* Two-Finger Pinch-to-Zoom Profile Picture Cropper */}
      {cropSource && (
        <ImageCropperModal
          imageSrc={cropSource}
          onCancel={() => setCropSource(null)}
          onConfirm={(croppedUrl) => {
            setPfpUrl(croppedUrl);
            setCropSource(null);
            setStatusMsg({ type: 'ok', text: 'Photo cropped. Tap Save Changes to apply.' });
          }}
        />
      )}
    </div>
  );
};
