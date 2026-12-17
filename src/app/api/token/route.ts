/**
 * /api/token — issues a LiveKit JWT for the browser participant
 *
 * GET /api/token?room=checky-room-ab12cd34
 * Returns: { token: "eyJ...", room, identity }
 *
 * The room must match ROOM_PATTERN and the identity is always chosen by the
 * server; an `identity` query param is ignored.
 */

import { NextRequest, NextResponse } from 'next/server';
import { AccessToken } from 'livekit-server-sdk';
import { checkRoom, newIdentity } from '@/lib/requestValidation';
import { clientKey, createRateLimiter } from '@/lib/rateLimit';

// Long enough for a shopping trip, short enough that a leaked token expires soon.
const TOKEN_TTL = '1h';

// A session needs one token; a few retries a minute covers reconnects.
const tokenLimiter = createRateLimiter({ limit: 10, windowMs: 60_000 });

export async function GET(req: NextRequest) {
  const limited = tokenLimiter.check(clientKey(req.headers));
  if (!limited.ok) {
    return NextResponse.json(
      { error: 'Too many token requests. Try again shortly.' },
      { status: 429, headers: { 'Retry-After': String(limited.retryAfterSec) } }
    );
  }

  const apiKey = process.env.LIVEKIT_API_KEY;
  const apiSecret = process.env.LIVEKIT_API_SECRET;

  if (!apiKey || !apiSecret) {
    return NextResponse.json(
      { error: 'LIVEKIT_API_KEY and LIVEKIT_API_SECRET must be set in .env.local' },
      { status: 500 }
    );
  }

  const { searchParams } = new URL(req.url);
  const roomCheck = checkRoom(searchParams.get('room'));
  if (!roomCheck.ok) {
    return NextResponse.json({ error: roomCheck.error }, { status: 400 });
  }
  const room = roomCheck.room;
  const identity = newIdentity();

  const at = new AccessToken(apiKey, apiSecret, {
    identity,
    ttl: TOKEN_TTL,
  });

  at.addGrant({
    roomJoin: true,
    room,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });

  const token = await at.toJwt();
  return NextResponse.json({ token, room, identity });
}
