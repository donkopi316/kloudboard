# Backend Implementation Guide

This document outlines all new features and changes that require backend API implementation or database modifications to support the frontend UI enhancements.

---

## Table of Contents

1. [Multi-Board System](#1-multi-board-system)
2. [Review/Comments System](#2-reviewcomments-system)
3. [File Management Enhancements](#3-file-management-enhancements)
4. [Global Search](#4-global-search)
5. [Calendar Events](#5-calendar-events)
6. [Economy Dashboard](#6-economy-dashboard)
7. [Database Schema Changes](#7-database-schema-changes)
8. [API Endpoints Summary](#8-api-endpoints-summary)

---

## 1. Multi-Board System

### Overview
Users can now create multiple boards (kanban boards) within a project, not just a single default board. Each board has its own set of columns/stages and videos.

### Required Database Changes

```sql
-- New table: boards
CREATE TABLE boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  color VARCHAR(7), -- hex color e.g. "#3B82F6"
  icon VARCHAR(50), -- icon identifier
  is_default BOOLEAN DEFAULT false,
  position INTEGER DEFAULT 0, -- for ordering boards
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

-- Add board_id to existing stages table
ALTER TABLE stages ADD COLUMN board_id UUID REFERENCES boards(id) ON DELETE CASCADE;

-- Add board_id to videos table (optional, if videos belong to specific boards)
ALTER TABLE videos ADD COLUMN board_id UUID REFERENCES boards(id) ON DELETE SET NULL;
```

### Required API Endpoints

#### `GET /api/projects/[projectId]/boards`
List all boards for a project.

**Response:**
```json
{
  "boards": [
    {
      "id": "uuid",
      "name": "Main Board",
      "description": "Primary production board",
      "color": "#3B82F6",
      "icon": "kanban",
      "is_default": true,
      "position": 0,
      "created_at": "2024-01-30T10:00:00Z"
    }
  ]
}
```

#### `POST /api/projects/[projectId]/boards`
Create a new board.

**Request:**
```json
{
  "name": "New Board",
  "description": "Optional description",
  "color": "#10B981",
  "icon": "list"
}
```

#### `PATCH /api/projects/[projectId]/boards/[boardId]`
Update a board (rename, change color, etc.)

**Request:**
```json
{
  "name": "Updated Name",
  "color": "#EF4444"
}
```

#### `DELETE /api/projects/[projectId]/boards/[boardId]`
Delete a board. Should handle:
- Cannot delete the default board
- Move videos to default board or prompt user
- Delete associated stages

#### `PATCH /api/projects/[projectId]/boards/reorder`
Reorder boards.

**Request:**
```json
{
  "board_ids": ["uuid1", "uuid2", "uuid3"]
}
```

### Frontend Files
- `components/board/board-selector.tsx` - Board dropdown selector
- `components/board/create-board-modal.tsx` - Create board modal
- `components/board/edit-board-modal.tsx` - Edit board modal
- `app/dashboard/board/page.tsx` - Updated to support multiple boards

---

## 2. Review/Comments System

### Overview
A Frame.io-style review system for attachments (videos, images, PDFs, documents). Users can leave timestamped comments on media files.

### Required Database Changes

```sql
-- New table: attachment_comments
CREATE TABLE attachment_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_id UUID NOT NULL REFERENCES video_attachments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  content TEXT NOT NULL,
  timestamp_seconds DECIMAL(10,3), -- for video/audio: position in seconds (e.g., 45.250)
  parent_id UUID REFERENCES attachment_comments(id) ON DELETE CASCADE, -- for threaded replies
  is_resolved BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for efficient queries
CREATE INDEX idx_attachment_comments_attachment ON attachment_comments(attachment_id);
CREATE INDEX idx_attachment_comments_timestamp ON attachment_comments(attachment_id, timestamp_seconds);
```

### Required API Endpoints

#### `GET /api/attachments/[attachmentId]/comments`
Get all comments for an attachment.

**Query params:**
- `sort`: `timestamp` | `created_at` (default: `created_at`)

**Response:**
```json
{
  "comments": [
    {
      "id": "uuid",
      "content": "Great shot at this moment!",
      "timestamp_seconds": 45.5,
      "user": {
        "id": "uuid",
        "full_name": "John Doe",
        "avatar_url": "https://..."
      },
      "is_resolved": false,
      "created_at": "2024-01-30T10:00:00Z",
      "replies": []
    }
  ]
}
```

#### `POST /api/attachments/[attachmentId]/comments`
Create a new comment.

**Request:**
```json
{
  "content": "Comment text here",
  "timestamp_seconds": 45.5,
  "parent_id": null
}
```

#### `PATCH /api/attachments/[attachmentId]/comments/[commentId]`
Update a comment (edit content or resolve).

**Request:**
```json
{
  "content": "Updated content",
  "is_resolved": true
}
```

#### `DELETE /api/attachments/[attachmentId]/comments/[commentId]`
Delete a comment.

### Share Link System (Optional Enhancement)

For public review links:

```sql
-- New table: attachment_share_links
CREATE TABLE attachment_share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_id UUID NOT NULL REFERENCES video_attachments(id) ON DELETE CASCADE,
  token VARCHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE,
  allow_comments BOOLEAN DEFAULT true,
  password_hash VARCHAR(255), -- optional password protection
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

#### `POST /api/attachments/[attachmentId]/share`
Generate a share link.

**Request:**
```json
{
  "expires_in_days": 7,
  "allow_comments": true,
  "password": null
}
```

**Response:**
```json
{
  "share_url": "https://app.kloudboard.com/review/abc123token",
  "token": "abc123token",
  "expires_at": "2024-02-06T10:00:00Z"
}
```

### Frontend Files
- `components/drive/review-viewer.tsx` - Main review component
- `app/dashboard/review/page.tsx` - Review page (if created)
- `components/videos/video-attachments-tab.tsx` - Links to review

---

## 3. File Management Enhancements

### Move File/Folder Functionality

#### `PATCH /api/projects/[projectId]/drive/files/[fileId]/move`
Move a file to a different folder.

**Request:**
```json
{
  "target_folder_id": "uuid" // null for root
}
```

### Bulk Operations (Future Enhancement)

#### `POST /api/projects/[projectId]/drive/bulk`
Bulk file operations.

**Request:**
```json
{
  "operation": "move" | "delete" | "copy",
  "file_ids": ["uuid1", "uuid2"],
  "target_folder_id": "uuid"
}
```

### Frontend Files
- `components/drive/move-file-modal.tsx` - Move file modal

---

## 4. Global Search

### Overview
Global search across the application (pages, videos, files, team members).

### Required API Endpoint

#### `GET /api/search`
Global search endpoint.

**Query params:**
- `q`: search query
- `types`: comma-separated list of types to search (`videos,files,members,events`)
- `project_id`: optional project filter
- `limit`: max results per type (default: 5)

**Response:**
```json
{
  "videos": [
    {
      "id": "uuid",
      "title": "Video Title",
      "status": "in_progress",
      "project_id": "uuid"
    }
  ],
  "files": [
    {
      "id": "uuid",
      "name": "document.pdf",
      "folder_id": "uuid"
    }
  ],
  "members": [
    {
      "id": "uuid",
      "full_name": "John Doe",
      "email": "john@example.com"
    }
  ],
  "events": [
    {
      "id": "uuid",
      "title": "Team Meeting",
      "event_date": "2024-02-01T14:00:00Z"
    }
  ]
}
```

### Frontend Files
- `components/global-search-modal.tsx` - Search modal component

---

## 5. Calendar Events

### Existing Functionality Check
Verify the events API supports:

#### `GET /api/events`
List events for current user/project.

#### `POST /api/events`
Create a new event.

**Request:**
```json
{
  "title": "Event Title",
  "description": "Optional description",
  "event_date": "2024-02-01T14:00:00Z",
  "all_day": false,
  "color": "#3B82F6"
}
```

#### `PATCH /api/events/[eventId]`
Update an event.

#### `DELETE /api/events/[eventId]`
Delete an event.

### Frontend Files
- `components/calendar/day-details-dialog.tsx` - Day details modal
- `components/calendar/create-event-dialog.tsx` - Create event
- `components/calendar/event-detail-dialog.tsx` - Event details

---

## 6. Economy Dashboard

### Overview
Enhanced economy page with stat cards showing income, expenses, net, and pending amounts.

### Required API Enhancement

#### `GET /api/projects/[projectId]/economy/summary`
Get economy summary stats.

**Response:**
```json
{
  "total_income": 15000.00,
  "total_expenses": 5000.00,
  "net_profit": 10000.00,
  "pending_income": 2500.00,
  "pending_expenses": 500.00,
  "currency": "USD",
  "period": {
    "start": "2024-01-01",
    "end": "2024-01-31"
  }
}
```

### Frontend Files
- `components/economy/economy-dashboard-section.tsx`
- `app/dashboard/economy/page.tsx`

---

## 7. Database Schema Changes

### Summary of All New Tables

```sql
-- 1. Boards table (for multi-board support)
CREATE TABLE boards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  color VARCHAR(7),
  icon VARCHAR(50),
  is_default BOOLEAN DEFAULT false,
  position INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID REFERENCES auth.users(id)
);

-- 2. Attachment comments table
CREATE TABLE attachment_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_id UUID NOT NULL REFERENCES video_attachments(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id),
  content TEXT NOT NULL,
  timestamp_seconds DECIMAL(10,3),
  parent_id UUID REFERENCES attachment_comments(id) ON DELETE CASCADE,
  is_resolved BOOLEAN DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. Share links table (optional)
CREATE TABLE attachment_share_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attachment_id UUID NOT NULL REFERENCES video_attachments(id) ON DELETE CASCADE,
  token VARCHAR(64) UNIQUE NOT NULL,
  expires_at TIMESTAMP WITH TIME ZONE,
  allow_comments BOOLEAN DEFAULT true,
  password_hash VARCHAR(255),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. Alter existing tables
ALTER TABLE stages ADD COLUMN board_id UUID REFERENCES boards(id) ON DELETE CASCADE;
ALTER TABLE videos ADD COLUMN board_id UUID REFERENCES boards(id) ON DELETE SET NULL;

-- 5. Indexes
CREATE INDEX idx_boards_project ON boards(project_id);
CREATE INDEX idx_attachment_comments_attachment ON attachment_comments(attachment_id);
CREATE INDEX idx_attachment_comments_timestamp ON attachment_comments(attachment_id, timestamp_seconds);
CREATE INDEX idx_stages_board ON stages(board_id);
```

---

## 8. API Endpoints Summary

| Method | Endpoint | Description | Priority |
|--------|----------|-------------|----------|
| GET | `/api/projects/[projectId]/boards` | List boards | High |
| POST | `/api/projects/[projectId]/boards` | Create board | High |
| PATCH | `/api/projects/[projectId]/boards/[boardId]` | Update board | High |
| DELETE | `/api/projects/[projectId]/boards/[boardId]` | Delete board | High |
| PATCH | `/api/projects/[projectId]/boards/reorder` | Reorder boards | Medium |
| GET | `/api/attachments/[attachmentId]/comments` | List comments | High |
| POST | `/api/attachments/[attachmentId]/comments` | Create comment | High |
| PATCH | `/api/attachments/[attachmentId]/comments/[commentId]` | Update comment | Medium |
| DELETE | `/api/attachments/[attachmentId]/comments/[commentId]` | Delete comment | Medium |
| POST | `/api/attachments/[attachmentId]/share` | Generate share link | Low |
| PATCH | `/api/projects/[projectId]/drive/files/[fileId]/move` | Move file | Medium |
| GET | `/api/search` | Global search | Medium |
| GET | `/api/projects/[projectId]/economy/summary` | Economy stats | Medium |

---

## Migration Strategy

1. **Phase 1 - Database**: Run the SQL migrations to create new tables and alter existing ones
2. **Phase 2 - Boards API**: Implement board CRUD endpoints (highest priority for frontend to work)
3. **Phase 3 - Comments API**: Implement attachment comments endpoints
4. **Phase 4 - Enhancements**: Move file, global search, economy summary

---

## Testing Checklist

- [ ] Board creation with default stages
- [ ] Board deletion (with video reassignment)
- [ ] Stage assignment to boards
- [ ] Video filtering by board
- [ ] Comment creation with timestamps
- [ ] Comment threading (replies)
- [ ] Share link generation and validation
- [ ] File move between folders
- [ ] Global search across entities
- [ ] Economy summary calculations

---

## Questions for Backend Developer

1. What is the current structure of the `stages` table? Does it already have a `project_id` reference?
2. How should videos be handled when a board is deleted? Move to default board or keep orphaned?
3. Should comments have edit history tracking?
4. What authentication is used for share links? JWT tokens or simple UUID tokens?
5. Should global search use full-text search (PostgreSQL) or a search service (Elasticsearch)?

---

## 9. AI Writing Assistant

### Overview
The document editor has a new AI writing assistant panel. Users select text, open the AI panel, and send instructions. The frontend streams the response and lets users apply edits back to the document.

### Required API Endpoint

#### `POST /api/ai/write`

**Request:**
```json
{
  "messages": [
    { "role": "user", "content": "Make this more concise" }
  ],
  "selectedText": "The optional selected text from the document",
  "documentContext": "First ~4000 chars of the document for context"
}
```

**Response:** Streaming text response (chunked `text/plain` or SSE).

The frontend reads `response.body.getReader()` to stream chunks as they arrive. Each chunk is plain text appended to the AI message.

**Auth:** Standard Bearer token (same as all other endpoints).

**Notes:**
- The `messages` array supports multi-turn conversation (user/assistant pairs)
- `selectedText` is optional — only present when user has selected text before sending
- `documentContext` provides surrounding document text for better context
- Response should stream to provide real-time feedback
- If using SSE format, each `data:` line should contain a text chunk

---

*Generated by Claude Code - February 28, 2026*
