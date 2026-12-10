/**
 * Input checks for the public API routes. Kept free of Next.js and
 * path-alias imports so it can be unit-tested with plain Node.
 */

/** Rooms the browser creates look like `checky-room-ab12cd34`. */
export const ROOM_PATTERN = /^checky-room-[a-z0-9]{1,32}$/;

/** Longest product query we forward to Bright Data / Moss. */
export const MAX_KEYWORD_LENGTH = 200;

export type RoomCheck = { ok: true; room: string } | { ok: false; error: string };

export function checkRoom(room: string | null): RoomCheck {
  if (!room) return { ok: false, error: 'room is required' };
  if (!ROOM_PATTERN.test(room)) return { ok: false, error: 'invalid room name' };
  return { ok: true, room };
}

/**
 * The server, not the caller, picks the participant identity, so one browser
 * can't join a room as another participant (or as the agent).
 */
export function newIdentity(): string {
  return `user-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export type KeywordCheck = { ok: true; query: string } | { ok: false; error: string };

export function checkKeyword(keyword: unknown): KeywordCheck {
  if (typeof keyword !== 'string' || keyword.trim().length === 0) {
    return { ok: false, error: 'keyword is required' };
  }
  const query = keyword.trim().replace(/\s+/g, ' ');
  if (query.length > MAX_KEYWORD_LENGTH) {
    return { ok: false, error: `keyword must be at most ${MAX_KEYWORD_LENGTH} characters` };
  }
  return { ok: true, query };
}
