import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { UserProfile } from '../types';
import { db, handleFirestoreError, LIMITS, OperationType } from './firebase';
import { generateFakePhoneNumber, normalizePhoneKey } from './phoneNumbers';

export function getPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

export function sanitizeUsername(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, LIMITS.USERNAME_MAX);
}

function buildDefaultUsername(user: User): string {
  const emailPrefix = user.email ? user.email.split('@')[0] : '';
  const base = sanitizeUsername(emailPrefix || user.displayName || 'user');
  const suffix = user.uid.slice(0, 4).toLowerCase().replace(/[^a-z0-9]/g, 'x');
  const trimmed = base.slice(0, LIMITS.USERNAME_MAX - 5);
  const candidate = trimmed.length >= 2 ? `${trimmed}_${suffix}` : `user_${suffix}`;
  return candidate.slice(0, LIMITS.USERNAME_MAX);
}

/**
 * Claims an unused virtual phone number in phoneDirectory/{phoneKey} and returns { phoneNumber, phoneKey }.
 */
export async function claimVirtualPhoneNumber(
  uid: string,
  countryCode: string,
  requestedNumber?: string,
  previousPhoneKey?: string
): Promise<{ phoneNumber: string; phoneKey: string; phoneCountry: string }> {
  // If user entered a specific number, try claiming it once
  if (requestedNumber && requestedNumber.trim()) {
    const phoneKey = normalizePhoneKey(requestedNumber);
    if (!phoneKey) {
      throw new Error('Enter a valid phone number with country code (e.g. +44 7700 912345).');
    }

    if (phoneKey === previousPhoneKey) {
      return { phoneNumber: requestedNumber.trim(), phoneKey, phoneCountry: countryCode };
    }

    const dirRef = doc(db, 'phoneDirectory', phoneKey);
    const existingSnap = await getDoc(dirRef);
    if (existingSnap.exists() && existingSnap.data()?.uid !== uid) {
      throw new Error('That virtual number is already taken. Try generating a new one.');
    }

    const batch = writeBatch(db);
    if (previousPhoneKey && previousPhoneKey !== phoneKey) {
      batch.delete(doc(db, 'phoneDirectory', previousPhoneKey));
    }
    if (!existingSnap.exists()) {
      batch.set(dirRef, {
        phoneKey,
        uid,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return { phoneNumber: requestedNumber.trim(), phoneKey, phoneCountry: countryCode };
  }

  // Auto-generate up to 6 attempts to avoid rare collision
  for (let attempt = 0; attempt < 6; attempt++) {
    const generated = generateFakePhoneNumber(countryCode);
    const phoneKey = normalizePhoneKey(generated);
    if (!phoneKey) continue;
    const dirRef = doc(db, 'phoneDirectory', phoneKey);
    const snap = await getDoc(dirRef);
    if (snap.exists()) continue;

    const batch = writeBatch(db);
    if (previousPhoneKey && previousPhoneKey !== phoneKey) {
      batch.delete(doc(db, 'phoneDirectory', previousPhoneKey));
    }
    batch.set(dirRef, {
      phoneKey,
      uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return { phoneNumber: generated, phoneKey, phoneCountry: countryCode };
  }

  throw new Error('Could not generate a unique number right now. Please try again.');
}

export async function ensureUserProfile(
  user: User,
  initialPhone?: { phoneNumber: string; phoneCountry: string; displayName?: string }
): Promise<UserProfile> {
  const path = `profiles/${user.uid}`;
  const ref = doc(db, 'profiles', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data() as Partial<UserProfile>;
      // Ensure legacy profiles have default empty phone fields normalized safely
      return {
        uid: data.uid || user.uid,
        displayName: data.displayName || user.displayName || 'User',
        username: data.username || buildDefaultUsername(user),
        phoneNumber: data.phoneNumber || '',
        phoneKey: data.phoneKey || '',
        phoneCountry: data.phoneCountry || '',
        pfpUrl: data.pfpUrl || '',
        bannerUrl: data.bannerUrl || '',
        description: data.description || '',
        isDiscoverable: false,
        createdAt: data.createdAt ?? null,
        updatedAt: data.updatedAt ?? null,
      };
    }

    const displayName = (initialPhone?.displayName?.trim() || user.displayName?.trim() || 'New User').slice(
      0,
      LIMITS.DISPLAY_NAME_MAX
    );
    const username = buildDefaultUsername(user);

    let phoneNumber = '';
    let phoneKey = '';
    let phoneCountry = '';

    if (initialPhone?.phoneNumber && initialPhone?.phoneCountry) {
      try {
        const claimed = await claimVirtualPhoneNumber(
          user.uid,
          initialPhone.phoneCountry,
          initialPhone.phoneNumber
        );
        phoneNumber = claimed.phoneNumber;
        phoneKey = claimed.phoneKey;
        phoneCountry = claimed.phoneCountry;
      } catch {
        // Fallback to auto-generating a fresh unique number for the selected country
        const fallback = await claimVirtualPhoneNumber(user.uid, initialPhone.phoneCountry);
        phoneNumber = fallback.phoneNumber;
        phoneKey = fallback.phoneKey;
        phoneCountry = fallback.phoneCountry;
      }
    }

    const newProfile = {
      uid: user.uid,
      displayName,
      username,
      phoneNumber,
      phoneKey,
      phoneCountry,
      pfpUrl: '',
      bannerUrl: '',
      description: '',
      isDiscoverable: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, newProfile);
    const createdSnap = await getDoc(ref);
    return (
      (createdSnap.data() as UserProfile) ?? {
        ...newProfile,
        createdAt: null,
        updatedAt: null,
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function assignVirtualPhoneToProfile(
  currentProfile: UserProfile,
  countryCode: string,
  requestedNumber?: string
): Promise<{ phoneNumber: string; phoneKey: string; phoneCountry: string }> {
  const path = `profiles/${currentProfile.uid}`;
  try {
    const claimed = await claimVirtualPhoneNumber(
      currentProfile.uid,
      countryCode,
      requestedNumber,
      currentProfile.phoneKey || undefined
    );

    // Update profile (also supports legacy docs missing phone fields by passing full updated set)
    await setDoc(doc(db, 'profiles', currentProfile.uid), {
      uid: currentProfile.uid,
      displayName: currentProfile.displayName,
      username: currentProfile.username,
      phoneNumber: claimed.phoneNumber,
      phoneKey: claimed.phoneKey,
      phoneCountry: claimed.phoneCountry,
      pfpUrl: currentProfile.pfpUrl || '',
      bannerUrl: currentProfile.bannerUrl || '',
      description: currentProfile.description || '',
      isDiscoverable: false,
      createdAt: currentProfile.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return claimed;
  } catch (error) {
    if (error instanceof Error && (error.message.includes('taken') || error.message.includes('valid phone'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfile(
  currentProfile: UserProfile,
  updates: {
    displayName: string;
    username: string;
    pfpUrl: string;
    bannerUrl: string;
    description: string;
  }
): Promise<void> {
  const cleanName = updates.displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
  const cleanUser = sanitizeUsername(updates.username);

  if (cleanName.length < LIMITS.DISPLAY_NAME_MIN) {
    throw new Error('Display name cannot be empty.');
  }
  if (cleanUser.length < LIMITS.USERNAME_MIN || !LIMITS.USERNAME_REGEX.test(cleanUser)) {
    throw new Error('Username must be 3–24 chars (letters, numbers, _ or .).');
  }
  if (updates.pfpUrl.length > LIMITS.PFP_MAX_LEN) {
    throw new Error('Profile photo is too large after compression.');
  }
  if (updates.bannerUrl.length > LIMITS.BANNER_MAX_LEN) {
    throw new Error('Banner image is too large after compression.');
  }

  const path = `profiles/${currentProfile.uid}`;
  try {
    await updateDoc(doc(db, 'profiles', currentProfile.uid), {
      displayName: cleanName,
      username: cleanUser,
      phoneNumber: currentProfile.phoneNumber || '',
      phoneKey: currentProfile.phoneKey || '',
      phoneCountry: currentProfile.phoneCountry || '',
      pfpUrl: updates.pfpUrl,
      bannerUrl: updates.bannerUrl,
      description: updates.description.trim().slice(0, LIMITS.DESCRIPTION_MAX),
      isDiscoverable: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Exact lookup ONLY — friends can only find and add you by your virtual phone number.
 */
export async function lookupUserByPhoneNumber(
  rawPhone: string,
  fallbackDialCode?: string
): Promise<UserProfile | null> {
  const phoneKey = normalizePhoneKey(rawPhone, fallbackDialCode);
  if (!phoneKey) {
    throw new Error('Enter a valid phone number including country code (e.g. +44 7700 912345).');
  }

  const dirPath = `phoneDirectory/${phoneKey}`;
  try {
    const dirSnap = await getDoc(doc(db, 'phoneDirectory', phoneKey));
    if (!dirSnap.exists()) return null;
    const targetUid = dirSnap.data()?.uid as string | undefined;
    if (!targetUid) return null;

    const profSnap = await getDoc(doc(db, 'profiles', targetUid));
    if (!profSnap.exists()) return null;
    return profSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, dirPath);
  }
}

export async function fetchProfilesByUids(uids: string[]): Promise<Record<string, UserProfile>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const results: Record<string, UserProfile> = {};
  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'profiles', uid));
        if (snap.exists()) {
          results[uid] = snap.data() as UserProfile;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `profiles/${uid}`);
      }
    })
  );
  return results;
}

export async function sendFriendRequest(fromUid: string, toUid: string): Promise<void> {
  if (!fromUid || !toUid || fromUid === toUid) return;
  const pairId = getPairId(fromUid, toUid);
  const path = `friendRequests/${pairId}`;
  const users = [fromUid, toUid].sort();
  try {
    await setDoc(doc(db, 'friendRequests', pairId), {
      pairId,
      fromUid,
      toUid,
      users,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(pairId: string): Promise<void> {
  const path = `friendRequests/${pairId}`;
  try {
    await updateDoc(doc(db, 'friendRequests', pairId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFriendRequest(pairId: string): Promise<void> {
  const path = `friendRequests/${pairId}`;
  try {
    await deleteDoc(doc(db, 'friendRequests', pairId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveFriendNickname(
  ownerUid: string,
  friendUid: string,
  customName: string
): Promise<void> {
  const trimmed = customName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
  const path = `users/${ownerUid}/nicknames/${friendUid}`;
  try {
    if (!trimmed) {
      await deleteDoc(doc(db, 'users', ownerUid, 'nicknames', friendUid));
      return;
    }
    await setDoc(doc(db, 'users', ownerUid, 'nicknames', friendUid), {
      friendUid,
      customName: trimmed,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function sendTextMessage(
  chatId: string,
  participants: string[],
  senderId: string,
  text: string,
  chatExists: boolean
): Promise<void> {
  const cleanText = text.trim().slice(0, LIMITS.MESSAGE_TEXT_MAX);
  if (!cleanText) return;

  const sortedParticipants = [...participants].sort();
  const chatRef = doc(db, 'chats', chatId);
  const msgRef = doc(collection(db, 'chats', chatId, 'messages'));
  const preview = cleanText.slice(0, LIMITS.LAST_MESSAGE_MAX);

  try {
    const batch = writeBatch(db);
    if (chatExists) {
      batch.update(chatRef, {
        lastMessageText: preview,
        lastMessageType: 'text',
        lastSenderId: senderId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(chatRef, {
        chatId,
        participants: sortedParticipants,
        lastMessageText: preview,
        lastMessageType: 'text',
        lastSenderId: senderId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      senderId,
      type: 'text',
      text: cleanText,
      audioData: '',
      audioDuration: 0,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}/messages`);
  }
}

export async function sendVoiceMessage(
  chatId: string,
  participants: string[],
  senderId: string,
  audioData: string,
  audioDuration: number,
  chatExists: boolean
): Promise<void> {
  if (!audioData || audioData.length > LIMITS.VOICE_DATA_MAX_LEN) {
    throw new Error('Voice note is too large. Try a shorter recording.');
  }

  const safeDuration = Math.max(0.5, Math.min(60, Number(audioDuration.toFixed(1))));
  const sortedParticipants = [...participants].sort();
  const chatRef = doc(db, 'chats', chatId);
  const msgRef = doc(collection(db, 'chats', chatId, 'messages'));

  try {
    const batch = writeBatch(db);
    if (chatExists) {
      batch.update(chatRef, {
        lastMessageText: 'Voice Message',
        lastMessageType: 'voice',
        lastSenderId: senderId,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(chatRef, {
        chatId,
        participants: sortedParticipants,
        lastMessageText: 'Voice Message',
        lastMessageType: 'voice',
        lastSenderId: senderId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(msgRef, {
      senderId,
      type: 'voice',
      text: '',
      audioData,
      audioDuration: safeDuration,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}/messages`);
  }
}

export async function deleteMessage(chatId: string, messageId: string): Promise<void> {
  const path = `chats/${chatId}/messages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
