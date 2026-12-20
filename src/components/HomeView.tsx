import React, { useMemo, useState } from 'react';
import { Mic, Pencil, Search, UserPlus } from 'lucide-react';
import { ChatThread, UserProfile } from '../types';
import { Avatar } from './Avatar';

interface FriendEntry {
  profile: UserProfile;
  customName: string;
  pairId: string;
  chat: ChatThread | null;
}

interface HomeViewProps {
  currentUserProfile: UserProfile;
  friends: FriendEntry[];
  onOpenChat: (friend: UserProfile, pairId: string) => void;
  onGoToAddFriends: () => void;
  onGoToAccount: () => void;
  onRenameFriend: (friendUid: string, nextName: string) => Promise<void>;
  pendingIncomingCount: number;
}

function formatRelativeTime(chat: ChatThread | null): string {
  if (!chat?.updatedAt) return '';
  const date = chat.updatedAt.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const HomeView: React.FC<HomeViewProps> = ({
  currentUserProfile,
  friends,
  onOpenChat,
  onGoToAddFriends,
  onGoToAccount,
  onRenameFriend,
  pendingIncomingCount,
}) => {
  const [search, setSearch] = useState('');
  const [editingUid, setEditingUid] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...friends].sort((a, b) => {
      const aTime = a.chat?.updatedAt?.toMillis?.() ?? 0;
      const bTime = b.chat?.updatedAt?.toMillis?.() ?? 0;
      return bTime - aTime;
    });
    if (!q) return sorted;
    return sorted.filter((f) => {
      const display = (f.customName || f.profile.displayName).toLowerCase();
      return (
        display.includes(q) ||
        f.profile.displayName.toLowerCase().includes(q) ||
        f.profile.username.toLowerCase().includes(q)
      );
    });
  }, [friends, search]);

  return (
    <div className="flex h-full flex-col bg-black text-white">
      {/* Top dark iOS header matching texting UI */}
      <header className="shrink-0 border-b border-white/[0.08] bg-[#161618]/95 px-4 pt-4 pb-3 backdrop-blur-xl">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onGoToAccount}
            aria-label="Open Account"
            className="flex items-center gap-2 transition-opacity active:opacity-70"
          >
            <Avatar
              src={currentUserProfile.pfpUrl}
              name={currentUserProfile.displayName}
              size="sm"
            />
          </button>

          <h1 className="text-[17px] font-semibold tracking-tight text-white">Home</h1>

          <button
            type="button"
            onClick={onGoToAddFriends}
            aria-label="Add Friends"
            className="relative flex h-9 w-9 items-center justify-center rounded-full text-[#0A84FF] transition-opacity active:opacity-60"
          >
            <UserPlus className="h-[20px] w-[20px]" strokeWidth={1.9} />
            {pendingIncomingCount > 0 && (
              <span className="absolute top-0.5 right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF453A] px-1 text-[10px] font-bold text-white">
                {pendingIncomingCount}
              </span>
            )}
          </button>
        </div>

        {/* Search capsule */}
        <div className="mt-3 flex h-[34px] items-center gap-2 rounded-[10px] bg-[#2C2C2E]/80 px-2.5">
          <Search className="h-4 w-4 shrink-0 text-[#8E8E93]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search contacts"
            className="h-full w-full bg-transparent text-[15px] text-white placeholder-[#8E8E93] focus:outline-none"
          />
        </div>
      </header>

      {/* Contacts / Conversations list */}
      <main className="no-scrollbar flex-1 overflow-y-auto bg-black">
        {filtered.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-8 text-center">
            <p className="text-[17px] font-semibold text-white">
              {friends.length === 0 ? 'No contacts yet' : 'No matching contacts'}
            </p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#8E8E93]">
              {friends.length === 0
                ? 'Add friends using the site to start texting and sending voice notes.'
                : 'Try searching by display name or username.'}
            </p>
            {friends.length === 0 && (
              <button
                type="button"
                onClick={onGoToAddFriends}
                className="mt-5 rounded-full bg-[#1C85FF] px-5 py-2.5 text-[14px] font-semibold text-white transition-transform active:scale-95"
              >
                Add Friends
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-white/[0.08]">
            {filtered.map(({ profile, customName, pairId, chat }) => {
              const displayName = customName || profile.displayName;
              const isEditing = editingUid === profile.uid;

              return (
                <li key={profile.uid} className="bg-black px-4 py-3">
                  {isEditing ? (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        await onRenameFriend(profile.uid, draftName);
                        setEditingUid(null);
                      }}
                      className="flex items-center gap-2"
                    >
                      <Avatar src={profile.pfpUrl} name={displayName} size="md" />
                      <input
                        type="text"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        autoFocus
                        maxLength={40}
                        placeholder={profile.displayName}
                        className="h-9 flex-1 rounded-lg border border-white/15 bg-[#161618] px-2.5 text-[14.5px] text-white focus:border-[#0A84FF] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="rounded-lg bg-[#0A84FF] px-3 py-1.5 text-[13px] font-semibold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingUid(null)}
                        className="px-1.5 py-1.5 text-[13px] text-[#8E8E93]"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onOpenChat(profile, pairId)}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity active:opacity-70"
                      >
                        <Avatar src={profile.pfpUrl} name={displayName} size="md" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="truncate text-[16px] font-semibold text-white">
                              {displayName}
                            </span>
                            {chat?.updatedAt && (
                              <span className="shrink-0 text-[12px] text-[#8E8E93] tabular-nums">
                                {formatRelativeTime(chat)}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 truncate text-[13.5px] text-[#8E8E93]">
                            {chat ? (
                              chat.lastMessageType === 'voice' ? (
                                <>
                                  <Mic className="h-3.5 w-3.5 shrink-0" />
                                  <span>Voice Message</span>
                                </>
                              ) : (
                                <span className="truncate">
                                  {chat.lastSenderId === currentUserProfile.uid ? 'You: ' : ''}
                                  {chat.lastMessageText}
                                </span>
                              )
                            ) : (
                              <span className="truncate">@{profile.username}</span>
                            )}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingUid(profile.uid);
                          setDraftName(customName || profile.displayName);
                        }}
                        aria-label={`Change display name for ${displayName}`}
                        title="Edit Display Name"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[#6E6E73] transition-colors hover:bg-white/10 hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
};
