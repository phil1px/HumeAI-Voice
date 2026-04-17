# Plan: Fix API resilience + verify video playback

## Context
The app is mostly functional — RAG, Claude conversation, Hume TTS, video-based head, and the full-screen UI matching the Figma mockup are all built. Two issues surfaced during testing:

1. **Transient 500 errors from Anthropic API** crash the chat with no recovery
2. **Need to verify video clips are actually transitioning** during audio playback (user reported face stuck on neutral)

## Changes

### 1. Add retry logic to Claude API call
**File:** `src/app/api/ask-clint/route.ts`

- Wrap the `getAnthropic().messages.create()` call in a retry helper (3 attempts, exponential backoff: 1s, 2s, 4s)
- Only retry on 500/529 status errors (transient), not 400/401/429
- Log each retry attempt

### 2. Add client-side error handling with retry
**File:** `src/hooks/useConversation.ts`

- When the API returns a 500, show a user-friendly message and offer to retry
- Add a `retryLastMessage()` function to the hook

### 3. Verify video clip transitions are firing
**Files:** `src/components/VoiceChat/VoiceChat.tsx`, `src/components/VideoHead/VideoHead.tsx`

- Add console.log to `getVideoClip()` to trace state → clip mapping during testing
- Verify `activeClip` prop changes propagate to `VideoHead` crossfade
- Check that `state` transitions from `idle` → `thinking` → `speaking` → `idle` correctly during a conversation

### 4. Verify sprite sheet filename
**File:** `public/` directory

- Confirm whether the file is `sprite-sheet.png` or `sprite_sheet.png` — the code in `SpriteHead.tsx` expects a specific name (though this is now secondary since we're using video)

## Verification
1. Start dev server (`npm run dev`)
2. Click "Chat with ClintOS™"
3. Verify video transitions: idle → thinking → talking-neutral → idle
4. If Anthropic returns 500, verify retry logic kicks in and eventually succeeds
5. Verify Hume TTS audio plays back
6. Check captions toggle works
7. Check end chat resets to idle state
