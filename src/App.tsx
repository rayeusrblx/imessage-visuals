/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import { Home, MailCheck, Phone, User as UserIcon, UserPlus } from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AddFriendsView } from './components/AddFriendsView';
import { AuthGate, EmailSignUpPayload } from './components/AuthGate';
import { ChatView } from './components/ChatView';
import { HomeView } from './components/HomeView';
import { PhoneNumberPicker } from './components/PhoneNumberPicker';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import {
  assignVirtualPhoneToProfile,
  deleteFriendRequest,
  ensureUserProfile,
  fetchProfilesByUids,
  saveFriendNickname,
} from './lib/firestoreService';
import { generateFakePhoneNumber, normalizePhoneKey } from './lib/phoneNumbers';
import { AppTab, ChatThread, FriendRequest, UserProfile } from './types';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [currentProfile, setCurrentProfile] = useState<UserProfile | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [activeChatFriend, setActiveChatFriend] = useState<{
    profile: UserProfile;
    pairId: string;
  } | null>(null);

  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<Record<string, UserProfile>>({});
  const [nicknames, setNicknames] = useState<Record<string, string>>({});
  const [chatsById, setChatsById] = useState<Record<string, ChatThread>>({});

  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [checkingVerify, setCheckingVerify] = useState(false);

  // Onboarding virtual phone picker state (for Google sign-in or legacy profiles missing phoneKey)
  const [onboardCountry, setOnboardCountry] = useState('GB');
  const [onboardPhone, setOnboardPhone] = useState(() => generateFakePhoneNumber('GB'));
  const [onboardSaving, setOnboardSaving] = useState(false);
  const [onboardError, setOnboardError] = useState<string | null>(null);

  const pendingSignUpRef = useRef<{
    email: string;
    phoneNumber: string;
    phoneCountry: string;
    displayName: string;
  } | null>(null);

  // Auth gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setCurrentProfile(null);
        setFriendRequests([]);
        setFriendProfiles({});
        setNicknames({});
        setChatsById({});
        setActiveChatFriend(null);
        setAuthReady(true);
        return;
      }

      if (!nextUser.emailVerified) {
        setCurrentProfile(null);
        setAuthReady(true);
        return;
      }

      try {
        const pending = pendingSignUpRef.current;
        const matchedInitial =
          pending && pending.email === (nextUser.email || '').toLowerCase()
            ? {
                phoneNumber: pending.phoneNumber,
                phoneCountry: pending.phoneCountry,
                displayName: pending.displayName,
              }
            : undefined;
        if (matchedInitial) pendingSignUpRef.current = null;

        const ensured = await ensureUserProfile(nextUser, matchedInitial);
        setCurrentProfile(ensured);
      } catch (err) {
        console.error('Failed ensuring profile:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const uid = user?.emailVerified ? user.uid : null;

  // Live sync own profile
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `profiles/${uid}`;
    const unsub = onSnapshot(
      doc(db, 'profiles', uid),
      (snap) => {
        if (snap.exists()) {
          setCurrentProfile(snap.data() as UserProfile);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Live sync friend requests involving current user
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = 'friendRequests';
    const q = query(
      collection(db, path),
      where('users', 'array-contains', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as FriendRequest);
        setFriendRequests(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Live sync private custom display names for friends
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = `users/${uid}/nicknames`;
    const q = query(collection(db, 'users', uid, 'nicknames'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const map: Record<string, string> = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          if (typeof data.customName === 'string' && data.customName.trim()) {
            map[d.id] = data.customName;
          }
        });
        setNicknames(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Live sync chat metadata docs involving current user
  useEffect(() => {
    if (!authReady || !uid) return;
    const path = 'chats';
    const q = query(
      collection(db, path),
      where('participants', 'array-contains', uid),
      limit(50)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const map: Record<string, ChatThread> = {};
        snap.docs.forEach((d) => {
          map[d.id] = d.data() as ChatThread;
        });
        setChatsById(map);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [authReady, uid]);

  // Fetch public profiles for accepted friends AND pending incoming request senders
  const relatedProfileKey = useMemo(() => {
    if (!uid) return '';
    return Array.from(
      new Set(
        friendRequests
          .filter(
            (r) =>
              r.status === 'accepted' ||
              (r.status === 'pending' && r.toUid === uid)
          )
          .map((r) => (r.status === 'pending' ? r.fromUid : r.users.find((u) => u !== uid) || ''))
          .filter(Boolean)
      )
    )
      .sort()
      .join(',');
  }, [friendRequests, uid]);

  useEffect(() => {
    if (!authReady || !uid || !relatedProfileKey) {
      setFriendProfiles({});
      return;
    }
    const targetUids = relatedProfileKey.split(',');
    let cancelled = false;
    fetchProfilesByUids(targetUids)
      .then((res) => {
        if (!cancelled) setFriendProfiles(res);
      })
      .catch((err) => console.error('Failed loading friend profiles:', err));
    return () => {
      cancelled = true;
    };
  }, [authReady, uid, relatedProfileKey]);

  const friendEntries = useMemo(() => {
    if (!uid) return [];
    const list: {
      profile: UserProfile;
      customName: string;
      pairId: string;
      chat: ChatThread | null;
    }[] = [];
    for (const r of friendRequests) {
      if (r.status !== 'accepted') continue;
      const otherUid = r.users.find((u) => u !== uid);
      const profile = otherUid ? friendProfiles[otherUid] : undefined;
      if (!otherUid || !profile) continue;
      list.push({
        profile,
        customName: nicknames[otherUid] || '',
        pairId: r.pairId,
        chat: chatsById[r.pairId] ?? null,
      });
    }
    return list;
  }, [friendRequests, friendProfiles, nicknames, chatsById, uid]);

  const pendingIncomingCount = useMemo(() => {
    if (!uid) return 0;
    return friendRequests.filter((r) => r.status === 'pending' && r.toUid === uid).length;
  }, [friendRequests, uid]);

  const handleOpenChat = (friend: UserProfile, pairId: string) => {
    setFriendProfiles((prev) => ({ ...prev, [friend.uid]: friend }));
    setActiveChatFriend({ profile: friend, pairId });
  };

  const handleGoogleSignIn = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const handleEmailLogIn = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const handleEmailSignUp = async (payload: EmailSignUpPayload) => {
    pendingSignUpRef.current = {
      email: payload.email.trim().toLowerCase(),
      phoneNumber: payload.phoneNumber,
      phoneCountry: payload.phoneCountry,
      displayName: payload.displayName,
    };
    const cred = await createUserWithEmailAndPassword(auth, payload.email, payload.password);
    if (payload.displayName) {
      await updateProfile(cred.user, { displayName: payload.displayName });
    }
    if (!cred.user.emailVerified) {
      await sendEmailVerification(cred.user).catch(() => {});
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    setCheckingVerify(true);
    setVerifyNotice(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      if (auth.currentUser.emailVerified) {
        const pending = pendingSignUpRef.current;
        const matchedInitial =
          pending && pending.email === (auth.currentUser.email || '').toLowerCase()
            ? {
                phoneNumber: pending.phoneNumber,
                phoneCountry: pending.phoneCountry,
                displayName: pending.displayName,
              }
            : undefined;
        if (matchedInitial) pendingSignUpRef.current = null;

        const ensured = await ensureUserProfile(auth.currentUser, matchedInitial);
        setUser(auth.currentUser);
        setCurrentProfile(ensured);
      } else {
        setVerifyNotice('Email is not verified yet. Click the link sent to your inbox, then tap Refresh.');
      }
    } catch {
      setVerifyNotice('Could not refresh status. Try again.');
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleCompletePhoneOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) return;
    setOnboardError(null);
    if (!normalizePhoneKey(onboardPhone)) {
      setOnboardError('Enter or generate a valid virtual phone number.');
      return;
    }
    setOnboardSaving(true);
    try {
      const claimed = await assignVirtualPhoneToProfile(currentProfile, onboardCountry, onboardPhone);
      setCurrentProfile({
        ...currentProfile,
        phoneNumber: claimed.phoneNumber,
        phoneKey: claimed.phoneKey,
        phoneCountry: claimed.phoneCountry,
      });
    } catch (err) {
      setOnboardError(
        err instanceof Error ? err.message : 'Could not claim that virtual number.'
      );
    } finally {
      setOnboardSaving(false);
    }
  };

  const handleResendFirebaseVerification = async () => {
    if (!auth.currentUser) return;
    setVerifyNotice(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyNotice(`Verification link re-sent to ${auth.currentUser.email}.`);
    } catch {
      setVerifyNotice('Please wait a moment before resending.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-black text-[#8E8E93]">
        <span className="text-[14px]">Loading...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        onGoogleSignIn={handleGoogleSignIn}
        onEmailLogIn={handleEmailLogIn}
        onEmailSignUp={handleEmailSignUp}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-black px-6 text-white">
        <div className="flex w-full max-w-[340px] flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1C85FF]/20 text-[#1C85FF]">
            <MailCheck className="h-8 w-8" />
          </div>
          <h1 className="mt-4 text-[21px] font-bold">Confirm your email</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-[#8E8E93]">
            We sent a confirmation link to <span className="text-white">{user.email}</span>. Click it to unlock messaging.
          </p>
          <button
            type="button"
            disabled={checkingVerify}
            onClick={() => void handleRefreshVerification()}
            className="mt-6 h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white disabled:opacity-50"
          >
            {checkingVerify ? 'Checking...' : "I've Verified — Continue"}
          </button>
          <button
            type="button"
            onClick={() => void handleResendFirebaseVerification()}
            className="mt-3 text-[13.5px] font-medium text-[#0A84FF]"
          >
            Resend verification link
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-4 text-[13px] text-[#8E8E93]"
          >
            Sign out
          </button>
          {verifyNotice && (
            <p className="mt-4 text-[12.5px] leading-snug text-[#D1D1D6]">{verifyNotice}</p>
          )}
        </div>
      </div>
    );
  }

  if (!currentProfile) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-black text-[#8E8E93]">
        <span className="text-[14px]">Loading profile...</span>
      </div>
    );
  }

  // First-time onboarding gate for Google Sign-In or legacy accounts without a virtual phone number
  if (!currentProfile.phoneKey) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-black px-5 text-white">
        <form
          onSubmit={handleCompletePhoneOnboarding}
          className="flex w-full max-w-[360px] flex-col items-center"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1C85FF]/20 text-[#1C85FF]">
            <Phone className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-[22px] font-bold tracking-tight text-white">
            Pick Your Virtual Number
          </h1>
          <p className="mt-1.5 text-center text-[13px] leading-snug text-[#8E8E93]">
            Friends can only find and add you using this number. You can view or change it anytime in Account.
          </p>

          <div className="mt-5 w-full">
            <PhoneNumberPicker
              idPrefix="onboard-phone"
              countryCode={onboardCountry}
              phoneNumber={onboardPhone}
              onCountryChange={setOnboardCountry}
              onPhoneChange={setOnboardPhone}
            />
          </div>

          <button
            type="submit"
            disabled={onboardSaving}
            className="mt-4 h-11 w-full rounded-full bg-[#1C85FF] text-[15px] font-semibold text-white transition-transform active:scale-[0.98] disabled:opacity-50"
          >
            {onboardSaving ? 'Saving number...' : 'Continue'}
          </button>

          {onboardError && (
            <p className="mt-3 text-center text-[12.5px] text-[#FF453A]">{onboardError}</p>
          )}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="mt-4 text-[13px] text-[#8E8E93]"
          >
            Sign out
          </button>
        </form>
      </div>
    );
  }

  const activeChatProfile = activeChatFriend
    ? friendProfiles[activeChatFriend.profile.uid] || activeChatFriend.profile
    : null;

  return (
    <div className="flex h-screen w-screen justify-center overflow-hidden bg-black text-white">
      <div className="relative flex h-full w-full max-w-[440px] flex-col overflow-hidden bg-black sm:border-x sm:border-white/[0.08]">
        {activeChatFriend && activeChatProfile ? (
          <ChatView
            currentUserId={user.uid}
            friend={activeChatProfile}
            customDisplayName={nicknames[activeChatProfile.uid] || ''}
            chatId={activeChatFriend.pairId}
            chatThread={chatsById[activeChatFriend.pairId] || null}
            onBack={() => setActiveChatFriend(null)}
            onRemoveFriend={async (pairId) => {
              await deleteFriendRequest(pairId);
            }}
          />
        ) : (
          <>
            <div className="flex-1 overflow-hidden">
              {activeTab === 'home' && (
                <HomeView
                  currentUserProfile={currentProfile}
                  friends={friendEntries}
                  onOpenChat={handleOpenChat}
                  onGoToAddFriends={() => setActiveTab('friends')}
                  onGoToAccount={() => setActiveTab('account')}
                  onRenameFriend={(friendUid, nextName) =>
                    saveFriendNickname(user.uid, friendUid, nextName)
                  }
                  pendingIncomingCount={pendingIncomingCount}
                />
              )}
              {activeTab === 'friends' && (
                <AddFriendsView
                  currentUserId={user.uid}
                  currentUserPhone={currentProfile.phoneNumber}
                  requests={friendRequests}
                  requestProfiles={friendProfiles}
                  nicknames={nicknames}
                  onOpenChat={handleOpenChat}
                />
              )}
              {activeTab === 'account' && (
                <AccountView
                  profile={currentProfile}
                  onProfileSaved={(updated) => setCurrentProfile(updated)}
                  onSignOut={handleSignOut}
                />
              )}
            </div>

            {/* Clean dark iOS bottom tab bar */}
            <nav
              aria-label="Primary tabs"
              className="grid h-[64px] shrink-0 grid-cols-3 border-t border-white/[0.08] bg-[#161618]/95 pb-1 backdrop-blur-xl"
            >
              <button
                type="button"
                onClick={() => setActiveTab('home')}
                aria-current={activeTab === 'home' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'home' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                }`}
              >
                <Home className="h-[22px] w-[22px]" strokeWidth={activeTab === 'home' ? 2.2 : 1.7} />
                <span className="text-[10.5px] font-medium whitespace-nowrap">Home</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('friends')}
                aria-current={activeTab === 'friends' ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'friends' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                }`}
              >
                <div className="relative">
                  <UserPlus
                    className="h-[22px] w-[22px]"
                    strokeWidth={activeTab === 'friends' ? 2.2 : 1.7}
                  />
                  {pendingIncomingCount > 0 && (
                    <span className="absolute -top-1 -right-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF453A] px-1 text-[9.5px] font-bold text-white">
                      {pendingIncomingCount}
                    </span>
                  )}
                </div>
                <span className="text-[10.5px] font-medium whitespace-nowrap">Add Friends</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('account')}
                aria-current={activeTab === 'account' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 transition-colors ${
                  activeTab === 'account' ? 'text-[#0A84FF]' : 'text-[#8E8E93]'
                }`}
              >
                <UserIcon
                  className="h-[22px] w-[22px]"
                  strokeWidth={activeTab === 'account' ? 2.2 : 1.7}
                />
                <span className="text-[10.5px] font-medium whitespace-nowrap">Account</span>
              </button>
            </nav>
          </>
        )}
      </div>
    </div>
  );
}
