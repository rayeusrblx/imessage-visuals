import React, { useMemo, useState } from 'react';
import { Check, Phone, Search, UserPlus, X } from 'lucide-react';
import {
  acceptFriendRequest,
  deleteFriendRequest,
  getPairId,
  lookupUserByPhoneNumber,
  sendFriendRequest,
} from '../lib/firestoreService';
import { COUNTRIES, getCountryByCode } from '../lib/phoneNumbers';
import { FriendRequest, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface AddFriendsViewProps {
  currentUserId: string;
  currentUserPhone: string;
  requests: FriendRequest[];
  requestProfiles: Record<string, UserProfile>;
  nicknames: Record<string, string>;
  onOpenChat: (friend: UserProfile, pairId: string) => void;
}

export const AddFriendsView: React.FC<AddFriendsViewProps> = ({
  currentUserId,
  currentUserPhone,
  requests,
  requestProfiles,
  nicknames,
  onOpenChat,
}) => {
  const [countryCode, setCountryCode] = useState('GB');
  const [phoneInput, setPhoneInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<UserProfile | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedCountry = getCountryByCode(countryCode);

  const requestByOtherUid = useMemo(() => {
    const map: Record<string, FriendRequest> = {};
    for (const req of requests) {
      const other = req.users.find((u) => u !== currentUserId);
      if (other) map[other] = req;
    }
    return map;
  }, [requests, currentUserId]);

  const incomingRequests = useMemo(() => {
    return requests
      .filter((r) => r.status === 'pending' && r.toUid === currentUserId)
      .map((r) => ({
        request: r,
        profile: requestProfiles[r.fromUid] || null,
      }))
      .filter(
        (item): item is { request: FriendRequest; profile: UserProfile } => Boolean(item.profile)
      );
  }, [requests, requestProfiles, currentUserId]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setHasSearched(false);
    setSearchResult(null);

    if (!phoneInput.trim()) {
      setFeedback({ type: 'err', text: 'Enter a virtual phone number to find a friend.' });
      return;
    }

    setSearching(true);
    try {
      const found = await lookupUserByPhoneNumber(phoneInput, selectedCountry.dialCode);
      setHasSearched(true);
      if (!found) {
        setSearchResult(null);
      } else if (found.uid === currentUserId) {
        setSearchResult(null);
        setFeedback({ type: 'err', text: "That's your own virtual number." });
      } else {
        setSearchResult(found);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not search that number.',
      });
    } finally {
      setSearching(false);
    }
  };

  const handleAction = async (id: string, fn: () => Promise<void>, successMsg?: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      await fn();
      if (successMsg) setFeedback({ type: 'ok', text: successMsg });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const matchedReq = searchResult ? requestByOtherUid[searchResult.uid] : undefined;
  const matchedPairId = searchResult ? getPairId(currentUserId, searchResult.uid) : '';
  const matchedLabel = searchResult ? nicknames[searchResult.uid] || searchResult.displayName : '';

  return (
    <div className="flex h-full flex-col bg-black text-white">
      <header className="shrink-0 border-b border-white/[0.08] bg-[#161618]/95 px-4 pt-4 pb-3 backdrop-blur-xl">
        <div className="flex items-center justify-center">
          <h1 className="text-[17px] font-semibold tracking-tight">Add Friends</h1>
        </div>
        <p className="mt-1 text-center text-[12px] text-[#8E8E93]">
          Friends can only add you using your virtual number.
        </p>
      </header>

      <main className="no-scrollbar flex-1 overflow-y-auto bg-black px-4 pt-4 pb-6">
        {/* Exact Phone Number Search Form */}
        <form onSubmit={handleSearch} className="space-y-3">
          <div className="overflow-hidden rounded-2xl border border-white/[0.09] bg-[#161618]">
            <div className="border-b border-white/[0.08] px-3.5 py-2.5">
              <label htmlFor="find-country" className="block text-[11px] font-medium text-[#8E8E93]">
                Country Code
              </label>
              <div className="mt-1 flex items-center gap-2">
                <span className="text-[18px] leading-none" aria-hidden="true">
                  {selectedCountry.flag}
                </span>
                <select
                  id="find-country"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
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
              <label htmlFor="find-phone" className="block text-[11px] font-medium text-[#8E8E93]">
                Friend&apos;s Virtual Number
              </label>
              <div className="mt-1 flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#6E6E73]" />
                <input
                  id="find-phone"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder={`${selectedCountry.dialCode} ...`}
                  className="w-full bg-transparent text-[16px] font-medium tracking-wide text-white placeholder-[#636366] tabular-nums focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={searching}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            <Search className="h-4 w-4" />
            <span>{searching ? 'Searching...' : 'Find by Number'}</span>
          </button>
        </form>

        {currentUserPhone && (
          <p className="mt-3 text-center text-[12px] text-[#6E6E73] tabular-nums">
            Your number: <span className="text-[#A1A1A6]">{currentUserPhone}</span>
          </p>
        )}

        {feedback && (
          <div
            className={`mt-4 rounded-xl px-3.5 py-2.5 text-center text-[13px] ${
              feedback.type === 'ok'
                ? 'bg-[#30D158]/15 text-[#30D158]'
                : 'bg-[#FF453A]/15 text-[#FF453A]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* Exact Match Search Result */}
        {searchResult && (
          <div className="mt-5 rounded-2xl border border-white/[0.09] bg-[#161618] p-4">
            <div className="flex items-center gap-3">
              <Avatar src={searchResult.pfpUrl} name={matchedLabel} size="lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-semibold text-white">{matchedLabel}</p>
                <p className="truncate text-[12.5px] text-[#8E8E93] tabular-nums">
                  {getCountryByCode(searchResult.phoneCountry).flag}{' '}
                  {searchResult.phoneNumber || `@${searchResult.username}`}
                </p>
              </div>
            </div>

            <div className="mt-3.5">
              {!matchedReq && (
                <button
                  type="button"
                  disabled={busyId === searchResult.uid}
                  onClick={() =>
                    void handleAction(
                      searchResult.uid,
                      () => sendFriendRequest(currentUserId, searchResult.uid),
                      'Friend request sent.'
                    )
                  }
                  className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#1C85FF] text-[14px] font-semibold text-white disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Add Friend</span>
                </button>
              )}

              {matchedReq?.status === 'pending' && matchedReq.fromUid === currentUserId && (
                <button
                  type="button"
                  disabled={busyId === matchedPairId}
                  onClick={() =>
                    void handleAction(
                      matchedPairId,
                      () => deleteFriendRequest(matchedReq.pairId),
                      'Request cancelled.'
                    )
                  }
                  className="h-10 w-full rounded-full bg-white/10 text-[14px] font-medium text-[#D1D1D6] disabled:opacity-50"
                >
                  Request Sent (Cancel)
                </button>
              )}

              {matchedReq?.status === 'pending' && matchedReq.toUid === currentUserId && (
                <button
                  type="button"
                  disabled={busyId === matchedPairId}
                  onClick={() =>
                    void handleAction(
                      matchedPairId,
                      () => acceptFriendRequest(matchedReq.pairId),
                      'Friend request accepted.'
                    )
                  }
                  className="h-10 w-full rounded-full bg-[#30D158] text-[14px] font-semibold text-black disabled:opacity-50"
                >
                  Accept Friend Request
                </button>
              )}

              {matchedReq?.status === 'accepted' && (
                <button
                  type="button"
                  onClick={() => onOpenChat(searchResult, matchedReq.pairId)}
                  className="h-10 w-full rounded-full bg-[#262629] text-[14px] font-semibold text-[#0A84FF]"
                >
                  Open Chat
                </button>
              )}
            </div>
          </div>
        )}

        {hasSearched && !searchResult && !feedback && (
          <div className="mt-5 rounded-2xl border border-white/[0.08] bg-[#111113] px-4 py-6 text-center">
            <p className="text-[14.5px] font-medium text-white">No account found</p>
            <p className="mt-1 text-[12.5px] text-[#8E8E93]">
              Double-check the country code and virtual number.
            </p>
          </div>
        )}

        {/* Incoming Friend Requests */}
        {incomingRequests.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-[12px] font-medium text-[#8E8E93]">Friend Requests</h2>
            <ul className="divide-y divide-white/[0.08] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111113]">
              {incomingRequests.map(({ request, profile }) => (
                <li key={request.pairId} className="flex items-center gap-3 px-3.5 py-3">
                  <Avatar src={profile.pfpUrl} name={profile.displayName} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-white">
                      {profile.displayName}
                    </p>
                    <p className="truncate text-[12px] text-[#8E8E93] tabular-nums">
                      {profile.phoneNumber || `@${profile.username}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyId === request.pairId}
                      onClick={() =>
                        void handleAction(request.pairId, () => acceptFriendRequest(request.pairId))
                      }
                      aria-label={`Accept ${profile.displayName}`}
                      className="flex h-8 items-center gap-1 rounded-full bg-[#1C85FF] px-3 text-[12.5px] font-semibold text-white disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Accept</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyId === request.pairId}
                      onClick={() =>
                        void handleAction(request.pairId, () => deleteFriendRequest(request.pairId))
                      }
                      aria-label={`Decline ${profile.displayName}`}
                      className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#8E8E93] disabled:opacity-50"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
};
