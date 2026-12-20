import { Timestamp } from 'firebase/firestore';

export type AppTab = 'home' | 'friends' | 'account';

export interface UserProfile {
  uid: string;
  displayName: string;
  username: string;
  phoneNumber: string;
  phoneKey: string;
  phoneCountry: string;
  pfpUrl: string;
  bannerUrl: string;
  description: string;
  isDiscoverable: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FriendRequest {
  pairId: string;
  fromUid: string;
  toUid: string;
  users: string[];
  status: 'pending' | 'accepted';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface FriendNickname {
  friendUid: string;
  customName: string;
  updatedAt?: Timestamp | null;
}

export interface ChatThread {
  chatId: string;
  participants: string[];
  lastMessageText: string;
  lastMessageType: 'text' | 'voice';
  lastSenderId: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface MessageItem {
  id: string;
  senderId: string;
  type: 'text' | 'voice';
  text: string;
  audioData: string;
  audioDuration: number;
  createdAt?: Timestamp | null;
}
