export type MessageSender = 'me' | 'them';

export interface ChatMessage {
  id: string;
  sender: MessageSender;
  text: string;
  timestamp: number;
}

export type MaliTab = 'Account' | 'Message' | 'Keyboard & Mouse' | 'Fullscreen';

export interface ProfileSettings {
  name: string;
  avatarUrl: string | null;
}

export interface Point {
  x: number;
  y: number;
}

export interface ClickRipple {
  id: number;
  x: number;
  y: number;
}
