# Backend Handoff: Voice Notes Feature

## Overview

The frontend now supports recording and playing voice notes in two contexts:
1. **Chat messages** — voice messages in text channels (alongside text, GIF, and file messages)
2. **Review comments** — voice annotations on files (images, videos, audio, PDFs) in the review viewer

This document specifies the exact API contracts, database changes, and transcription flow needed on the backend.

---

## 1. Chat Voice Messages

### 1.1 Message Type Extension

The `type` column on `channel_messages` needs a new value:

```
'text' | 'attachment' | 'gif' | 'voice'
```

Add a nullable JSONB column:

```sql
ALTER TABLE channel_messages
  ADD COLUMN IF NOT EXISTS voice_metadata JSONB DEFAULT NULL;
```

**`voice_metadata` schema:**
```json
{
  "url": "https://s3.eu-central-003.backblazeb2.com/...",
  "duration": 45,
  "transcription": null
}
```

| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `url` | string | yes | B2 storage URL of the WebM audio file |
| `duration` | integer | yes | Recording length in whole seconds |
| `transcription` | string \| null | no | Transcribed text (populated async, starts as `null`) |

### 1.2 Upload Flow (existing endpoint)

**`POST /api/projects/{projectId}/chat/channels/{channelId}/attachments`**

No changes needed. The frontend uploads the voice recording as a regular file attachment:

```
Content-Type: multipart/form-data
file: voice-1711612345678.webm (audio/webm)
```

**Expected response:**
```json
{
  "url": "https://s3.eu-central-003.backblazeb2.com/bucket/path/voice-1711612345678.webm"
}
```

The frontend reads `response.url` or `response.attachment.url`.

### 1.3 Message Creation (existing endpoint, new fields)

**`POST /api/projects/{projectId}/chat/messages`**

The frontend sends:

```json
{
  "channelId": "uuid",
  "content": "🎙️ Voice note (0:45)",
  "client_id": "uuid",
  "attachments": ["https://b2-url/voice-file.webm"],
  "type": "voice",
  "voice_metadata": {
    "url": "https://b2-url/voice-file.webm",
    "duration": 45,
    "transcription": null
  }
}
```

**Backend should:**
1. Accept `type` and `voice_metadata` fields (ignore if unknown, for forward compat)
2. Store `type = 'voice'` in the `type` column
3. Store `voice_metadata` as JSONB
4. Store `attachments` array as usual
5. Return the created message with all fields preserved

**Expected response** (same structure as text/gif messages):
```json
{
  "id": "uuid",
  "channel_id": "uuid",
  "user_id": "uuid",
  "content": "🎙️ Voice note (0:45)",
  "type": "voice",
  "attachments": ["https://b2-url/voice-file.webm"],
  "voice_metadata": {
    "url": "https://b2-url/voice-file.webm",
    "duration": 45,
    "transcription": null
  },
  "client_id": "uuid",
  "created_at": "2026-03-29T...",
  "updated_at": "2026-03-29T...",
  "is_edited": false,
  "is_deleted": false,
  "parent_id": null,
  "sort_index": null
}
```

The frontend accepts the response wrapped in `{ data: ... }`, `{ message: ... }`, `{ result: ... }`, or as a bare object with `id` + `content`.

### 1.4 Message Retrieval

**`GET /api/projects/{projectId}/chat/channels/{channelId}/messages`**

Include `type` and `voice_metadata` in the response for each message. The frontend uses `type === "voice"` to render a voice player instead of text.

### 1.5 Realtime (Supabase)

If using postgres_changes on `channel_messages`, ensure `type` and `voice_metadata` columns are included in the realtime payload. The frontend listens on:
```
supabase.channel(`chat:{channelId}`).on('postgres_changes', ...)
```

---

## 2. Review Voice Comments

### 2.1 Schema Extension

Add three nullable columns to the `file_reviews` (or equivalent) table:

```sql
ALTER TABLE file_reviews
  ADD COLUMN IF NOT EXISTS voice_url TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS voice_duration INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS voice_transcription TEXT DEFAULT NULL;
```

### 2.2 Voice Upload Flow (existing endpoint)

**`POST /api/projects/{projectId}/drive/files/upload-url`**

The frontend requests a signed upload URL:

```json
{
  "fileName": "voice-1711612345678.webm",
  "contentType": "audio/webm",
  "parentId": null
}
```

**Expected response:**
```json
{
  "signedUrl": "https://s3.eu-central-003.backblazeb2.com/bucket/path?X-Amz-...",
  "storagePath": "projects/uuid/voice-1711612345678.webm"
}
```

The frontend then PUTs the blob directly to the signed URL and uses `storagePath` as the `voice_url` value in the review comment.

### 2.3 Review Comment Creation (existing endpoint, new fields)

**`POST /api/projects/{projectId}/drive/files/{fileId}/reviews`**

The frontend sends (voice comment):

```json
{
  "content": "🎙️ Voice note (0:45)",
  "timestamp_seconds": 12.5,
  "position_x": 50.2,
  "position_y": 30.1,
  "marker_width": null,
  "marker_height": null,
  "voice_url": "projects/uuid/voice-1711612345678.webm",
  "voice_duration": 45
}
```

For comparison, a regular text comment looks like:

```json
{
  "content": "The color here is off",
  "timestamp_seconds": 12.5,
  "position_x": 50.2,
  "position_y": 30.1,
  "marker_width": 10.0,
  "marker_height": 8.0,
  "annotations": [
    {
      "type": "circle",
      "color": "#ec4899",
      "strokeWidth": 3,
      "points": [{"x": 50, "y": 30}]
    }
  ]
}
```

**Backend should:**
1. Accept `voice_url` and `voice_duration` alongside existing fields
2. Store them in the new columns
3. Return the created review with these fields included

**Expected response:**
```json
{
  "review": {
    "id": "uuid",
    "content": "🎙️ Voice note (0:45)",
    "timestamp_seconds": 12.5,
    "position_x": 50.2,
    "position_y": 30.1,
    "marker_width": null,
    "marker_height": null,
    "resolved": false,
    "created_at": "2026-03-29T...",
    "user_id": "uuid",
    "voice_url": "projects/uuid/voice-1711612345678.webm",
    "voice_duration": 45,
    "voice_transcription": null,
    "annotations": []
  }
}
```

### 2.4 Guest Review Comments

**`POST /api/projects/{projectId}/drive/files/{fileId}/reviews/guest`**

Same as above but with guest identity:

```json
{
  "guest": { "name": "John", "email": "john@example.com" },
  "content": "🎙️ Voice note (0:30)",
  "timestamp_seconds": 5.0,
  "voice_url": "projects/uuid/voice-file.webm",
  "voice_duration": 30
}
```

Header: `x-review-share-token: rv-{fileId}-{timestamp}-{random}`

### 2.5 Review Retrieval

When returning review comments (GET endpoint), include `voice_url`, `voice_duration`, and `voice_transcription` in each review object. The frontend checks `comment.voice_url` to decide whether to render a voice player or text.

---

## 3. Transcription Service

### 3.1 Endpoint (new)

**`POST /api/voice/transcribe`**

```json
{
  "fileUrl": "https://b2-url/voice-file.webm"
}
```

**Response:**
```json
{
  "transcription": "Hey, I think the color palette on this section needs to be warmer..."
}
```

### 3.2 Implementation

- Use OpenAI Whisper API (`POST https://api.openai.com/v1/audio/transcriptions`)
  - Model: `whisper-1`
  - Supports WebM/Opus format natively
  - Max file size: 25MB (our 5-min WebM recordings are typically <2MB)
- Download the audio file from B2 storage URL
- Send to Whisper API
- Return transcription text

### 3.3 When to Transcribe

**Option A — Synchronous (simpler):**
- Frontend calls `/api/voice/transcribe` after message/review creation
- Updates the message/review with transcription text via PATCH
- Shows "Transcribing..." placeholder in the UI

**Option B — Async via queue (recommended for production):**
- On message/review creation, if `voice_url` is present, enqueue a transcription job
- Worker picks up job, calls Whisper API, updates the database record
- Frontend receives updated `voice_transcription` via realtime or next fetch

### 3.4 Update Endpoints

Once transcription completes, update the record:

**Chat message:**
```sql
UPDATE channel_messages
SET voice_metadata = jsonb_set(voice_metadata, '{transcription}', '"transcribed text here"')
WHERE id = 'msg-uuid';
```

**Review comment:**
```sql
UPDATE file_reviews
SET voice_transcription = 'transcribed text here'
WHERE id = 'review-uuid';
```

The frontend will display the transcription as an expandable section below the audio player.

---

## 4. Audio File Specs

| Property | Value |
|----------|-------|
| Format | WebM container, Opus codec |
| MIME type | `audio/webm;codecs=opus` (or `audio/webm` fallback) |
| Max duration | 5 minutes (300 seconds) |
| Typical file size | ~50KB/min (speech), max ~2-3MB for 5 min |
| File naming | `voice-{unix-timestamp-ms}.webm` |

---

## 5. Database Migration Summary

```sql
-- 1. Chat messages: add voice_metadata column
ALTER TABLE channel_messages
  ADD COLUMN IF NOT EXISTS voice_metadata JSONB DEFAULT NULL;

-- 2. Ensure type column exists and supports 'voice'
-- (If type is an enum, add the new value)
-- ALTER TYPE channel_message_type ADD VALUE IF NOT EXISTS 'voice';

-- 3. File reviews: add voice columns
ALTER TABLE file_reviews
  ADD COLUMN IF NOT EXISTS voice_url TEXT DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS voice_duration INTEGER DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS voice_transcription TEXT DEFAULT NULL;

-- 4. Index for efficient voice message queries (optional)
CREATE INDEX IF NOT EXISTS idx_channel_messages_voice
  ON channel_messages (channel_id, created_at)
  WHERE type = 'voice';
```

---

## 6. File-Level Transcription (Video/Audio Files)

In addition to voice note transcription on comments, the frontend now supports full file-level transcription for video and audio files in the Drive review viewer.

### 6.1 Database Schema

Create a new `file_transcriptions` table:

```sql
CREATE TABLE IF NOT EXISTS file_transcriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_id UUID NOT NULL REFERENCES drive_files(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'completed', 'failed')),
  segments JSONB DEFAULT '[]',
  full_text TEXT DEFAULT '',
  language TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(file_id)
);
```

**`segments` JSONB schema:**
```json
[
  { "start": 0.0, "end": 3.5, "text": "Hello, welcome to the review." },
  { "start": 3.5, "end": 7.2, "text": "Today we're going to look at the new design." }
]
```

| Field | Type | Description |
|-------|------|-------------|
| `start` | float | Segment start time in seconds |
| `end` | float | Segment end time in seconds |
| `text` | string | Transcribed text for this segment |

### 6.2 Start Transcription

**`POST /api/projects/{projectId}/drive/files/{fileId}/transcribe`**

Starts a transcription job for the file's audio track.

**Response (201):**
```json
{
  "transcription": {
    "id": "uuid",
    "file_id": "uuid",
    "status": "pending",
    "segments": [],
    "full_text": "",
    "language": null,
    "created_at": "2026-03-29T..."
  }
}
```

**Backend should:**
1. Check if a transcription already exists for this file
   - If `completed`: return existing transcription (200)
   - If `pending`/`processing`: return existing record (200)
   - If `failed` or none: create new record with `status: 'pending'` and enqueue job
2. Enqueue an async transcription job:
   - Download the video/audio file from B2 storage
   - Extract audio (if video) using ffmpeg or similar
   - Send to OpenAI Whisper API with `response_format: "verbose_json"` and `timestamp_granularities: ["segment"]`
   - Parse response segments into `{ start, end, text }[]`
   - Update record: `status = 'completed'`, populate `segments`, `full_text`, `language`
   - On failure: `status = 'failed'`

### 6.3 Get Transcription

**`GET /api/projects/{projectId}/drive/files/{fileId}/transcription`**

Returns the transcription for a file, or null if none exists.

**Response (200):**
```json
{
  "transcription": {
    "id": "uuid",
    "file_id": "uuid",
    "status": "completed",
    "segments": [
      { "start": 0.0, "end": 3.5, "text": "Hello, welcome to the review." },
      { "start": 3.5, "end": 7.2, "text": "Today we're going to look at the new design." }
    ],
    "full_text": "Hello, welcome to the review. Today we're going to look at the new design.",
    "language": "en",
    "created_at": "2026-03-29T..."
  }
}
```

If no transcription exists: `{ "transcription": null }`

### 6.4 Whisper API Details

```
POST https://api.openai.com/v1/audio/transcriptions
Content-Type: multipart/form-data

file: <audio file>
model: whisper-1
response_format: verbose_json
timestamp_granularities: ["segment"]
```

Response includes `segments[]` with `start`, `end`, and `text` fields — map directly to our schema.

**Supported formats:** mp3, mp4, mpeg, mpga, m4a, wav, webm
**Max file size:** 25MB (for larger files, split audio before sending)

### 6.5 Frontend Behavior

- On opening a video/audio file in the review viewer, the frontend calls `GET .../transcription`
- If no transcription exists, the sidebar shows a "Transcribe" button
- On click, the frontend calls `POST .../transcribe` and then polls `GET .../transcription` every 5s
- Once `status === "completed"`, the frontend displays timestamped segments
- Clicking a segment seeks the media to that timestamp
- The active segment (matching current playback time) is highlighted

---

## 7. Testing Checklist

### Chat Voice Messages
- [ ] Upload WebM file via `/attachments` returns URL
- [ ] Create message with `type: "voice"` + `voice_metadata` succeeds
- [ ] GET messages returns `type` and `voice_metadata` fields
- [ ] Realtime broadcasts include voice fields
- [ ] `client_id` deduplication works for voice messages

### Review Voice Comments
- [ ] Get signed upload URL for `audio/webm` file succeeds
- [ ] PUT blob to signed URL succeeds
- [ ] Create review with `voice_url` + `voice_duration` succeeds
- [ ] GET reviews returns voice fields
- [ ] Guest review with voice note works (with share token)

### Transcription
- [ ] `/api/voice/transcribe` accepts B2 URL and returns text
- [ ] Transcription updates message/review record
- [ ] Frontend displays transcription after update

### File-Level Transcription
- [ ] `POST /api/projects/{id}/drive/files/{fileId}/transcribe` starts transcription
- [ ] `GET /api/projects/{id}/drive/files/{fileId}/transcription` returns transcription or null
- [ ] Transcription includes timestamped segments
- [ ] Status transitions: pending → processing → completed/failed
- [ ] Frontend can poll status until complete

### Edge Cases
- [ ] Message without `voice_metadata` still works (backward compat)
- [ ] Review without `voice_url` still works (backward compat)
- [ ] Null `transcription` handled gracefully
- [ ] Audio file > 25MB rejected with clear error (Whisper limit)
- [ ] Missing/expired B2 URL in transcription request returns 400
