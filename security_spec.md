# Security Specification

## Data Invariants
1. **Zero PII in public profiles**: `/profiles/{userId}` stores only public social fields (`uid`, `displayName`, `username`, `pfpUrl`, `bannerUrl`, `description`, `isDiscoverable`, `createdAt`, `updatedAt`). Emails and phone numbers are never stored in Firestore.
2. **Owner-only profile mutations**: Only `request.auth.uid == userId` with a verified email may create or update their own `/profiles/{userId}` document.
3. **Valid friend relationships**: Friend requests use deterministic sorted `pairId` (`minUid_maxUid`). Only `fromUid == request.auth.uid` can create a `'pending'` request to an existing profile, and only `toUid == request.auth.uid` can transition `'pending'` -> `'accepted'`.
4. **Private friend display names**: `/users/{userId}/nicknames/{friendUid}` is strictly readable and writable only by `userId`.
5. **Accepted-friend chat gate**: Creating `/chats/{chatId}` requires an accepted `friendRequests/{chatId}` document containing both participants. Reading/sending messages in `/chats/{chatId}/messages/{messageId}` requires membership in the parent chat's `participants`.
6. **Immutable messages & strict payload bounds**: Messages cannot be updated once created; only the sender may delete their own message. All strings, image data URLs, and voice note data URLs are strictly bounded.
7. **Temporal integrity**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## Dirty Dozen Attack Payloads (All Must Be Denied)
1. **Profile Identity Spoof**: `POST /profiles/victimUid` with `{ uid: "attackerUid" }`.
2. **Shadow Field Injection on Profile**: `UPDATE /profiles/self` adding `{ isAdmin: true }`.
3. **Unverified Email Write**: `CREATE /profiles/self` when `request.auth.token.email_verified == false`.
4. **Oversized Avatar Blob**: `UPDATE /profiles/self` with `pfpUrl` length `50000`.
5. **Self-Friend Request**: `CREATE /friendRequests/self_self` with `fromUid == toUid`.
6. **Sender Self-Accept**: `UPDATE /friendRequests/a_b` by `fromUid` setting `status: "accepted"`.
7. **Orphan Friend Request**: `CREATE /friendRequests/a_nonexistent` targeting a non-existent profile UID.
8. **Cross-User Nickname Read/Write**: `GET /users/victim/nicknames/friend` as `attacker`.
9. **Unauthorized Chat Creation**: `CREATE /chats/a_b` when `friendRequests/a_b` is still `'pending'`.
10. **Non-Participant Message Read**: `LIST /chats/a_b/messages` by `outsiderUid`.
11. **Message Spoofed Sender**: `CREATE /chats/a_b/messages/m1` by `a` with `senderId: "b"`.
12. **Client Timestamp Forgery / Oversized Voice Note**: `CREATE /chats/a_b/messages/m2` with `createdAt` in the past or `audioData` length `350000`.
