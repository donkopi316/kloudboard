# Kloudboard Beta QA Audit Report

**Date**: 2026-03-07
**Scope**: Full frontend codebase audit across all feature areas
**Total Issues Found**: 58

---

## SUMMARY

| Area | Critical | High | Medium | Low | Total |
|------|----------|------|--------|-----|-------|
| Auth & Session | 3 | 1 | 2 | 1 | 7 |
| Onboarding | 0 | 1 | 0 | 0 | 1 |
| Invitations | 0 | 1 | 0 | 2 | 3 |
| Account Settings | 0 | 1 | 1 | 2 | 4 |
| Permissions | 0 | 0 | 2 | 0 | 2 |
| Board | 2 | 1 | 1 | 0 | 4 |
| Videos/Tasks | 2 | 2 | 0 | 0 | 4 |
| Board Tracking | 1 | 0 | 1 | 0 | 2 |
| Templates | 0 | 0 | 1 | 0 | 1 |
| Calendar | 1 | 2 | 1 | 2 | 6 |
| Chat | 1 | 4 | 2 | 0 | 7 |
| Drive | 2 | 1 | 2 | 1 | 6 |
| Economy | 1 | 1 | 3 | 2 | 7 |
| Global/Infra | 0 | 1 | 1 | 2 | 4 |
| **TOTAL** | **13** | **16** | **17** | **12** | **58** |

---

## MUST FIX BEFORE BETA (Critical + High)

### Tier 1: Critical (13 issues)

#### AUTH-C1: Logout not using auth context
- **File**: `components/dashboard-sidebar.tsx`
- **Issue**: Sidebar calls `supabase.auth.signOut()` directly instead of `useAuth().logout()`. Access tokens remain in localStorage after logout.
- **Fix**: Replace with `useAuth().logout()`.

#### AUTH-C2: Login session verification race condition
- **File**: `components/auth/auth-form.tsx:130-153`
- **Issue**: No retry logic for `setSession()` itself. If it fails silently, subsequent `getSession()` calls fail but code doesn't detect this.
- **Fix**: Add try/catch around `setSession()` with retry; verify `session.user.id` matches expected user.

#### AUTH-C3: Logout error silently swallowed
- **File**: `contexts/auth-context.tsx:39-50`
- **Issue**: `logout()` catches all errors with empty catch, clears tokens and redirects even if signOut fails server-side.
- **Fix**: Log errors; optionally retry signOut once; ensure backend token invalidation.

#### BOARD-C1: Drag-drop errors silently swallowed
- **File**: `components/videos/kanban-board.tsx:393-399, 816-822`
- **Issue**: When video status PATCH fails, card vanishes/moves then reverts silently. No toast.
- **Fix**: Add error toast on status change failure.

#### BOARD-C2: Board member fetch has no error recovery
- **File**: `components/board/board-dashboard.tsx:42-72`
- **Issue**: `fetchAllBoardMembers()` silently swallows API errors. Members show as empty set forever.
- **Fix**: Add retry or warning that member data is unavailable.

#### BOARD-C3: Column reorder partial failure
- **File**: `components/videos/kanban-board.tsx:727-746`
- **Issue**: Sequential PATCH calls with no rollback. If call 3/5 fails, columns 1-2 are persisted but 3-5 are not.
- **Fix**: Add toast on failure; consider batch endpoint or rollback.

#### BOARD-C4: Import guard ref not reset on all error paths
- **File**: `components/board/import-board-modal.tsx:180-221`
- **Issue**: `importStartedRef.current` can get stuck as `true` on async error paths, blocking subsequent imports.
- **Fix**: Reset ref in all catch blocks.

#### BOARD-C5: Board tracking team data missing silently
- **File**: `hooks/use-board-tracking-analytics.ts:109-122`
- **Issue**: Team API failure sets `teamData` to `[]`. Analytics shows 0% with no explanation.
- **Fix**: Add error state for team metrics section.

#### CHAT-C1: No error handlers on real-time subscriptions
- **File**: `components/chat/room-view.tsx:253-401`
- **Issue**: Supabase real-time subscriptions have no error handlers. If connection drops, messages stop syncing silently.
- **Fix**: Add status handler to `.subscribe()` — show reconnection toast on `CHANNEL_ERROR`.

#### CAL-C1: Deadline fetch has no error UI
- **File**: `app/dashboard/calendar/page.tsx:434-479`
- **Issue**: `fetchDeadlines()` fails silently with only console.error. No user feedback.
- **Fix**: Add error toast when fetch fails.

#### DRIVE-C1: Upload errors not shown per-file
- **File**: `components/drive/upload-modal.tsx:127-182`
- **Issue**: If file #1 succeeds and file #2 fails, user sees success for all. Error only in console.
- **Fix**: Track per-file success/failure; show summary toast listing failures.

#### DRIVE-C2: localStorage access without SSR guard
- **File**: `app/dashboard/calendar/page.tsx:315`
- **Issue**: Direct `localStorage.getItem()` without `typeof window !== 'undefined'` check.
- **Fix**: Wrap in window check.

#### ECON-C1: Payouts page is a stub — no API integration
- **File**: `app/dashboard/payouts/page.tsx:175`
- **Issue**: Payouts initializes as `[]` and never fetches from API. Entire feature is non-functional.
- **Fix**: Implement API integration or hide feature from beta.

---

### Tier 2: High (16 issues)

#### AUTH-H1: Invitation accept flow missing data validation
- **File**: `app/invite/[token]/page.tsx:92-110`
- **Issue**: `response.json()` can fail silently; no validation of `data.project` structure. Success toast shows even if data is malformed.

#### AUTH-H2: Freelancer onboarding status not validated
- **File**: `app/invite/[token]/page.tsx:113-126`
- **Issue**: API failures silently caught; may skip onboarding when it shouldn't.

#### AUTH-H3: Account name validation too permissive
- **File**: `app/dashboard/account/page.tsx:214-231`
- **Issue**: No max length check. Allows emoji, special chars, extremely long names.

#### BOARD-H1: Column delete race condition
- **File**: `components/videos/kanban-board.tsx:442-488`
- **Issue**: Race between empty check and delete. Videos created between check and delete cause silent failure.

#### BOARD-H2: Video completion modal swallows team fetch error
- **File**: `components/videos/video-completion-modal.tsx:91-150`
- **Issue**: Team fetch error caught silently; user sees empty team list with no explanation.

#### BOARD-H3: Stage filter fallback masks real errors
- **File**: `app/api/projects/[projectId]/stages/route.ts:100-120`
- **Issue**: Missing column fallback also catches permission errors, timeouts, etc.

#### BOARD-H4: Completion modal has no error state for payout submission
- **File**: `components/videos/video-completion-modal.tsx:200-230`
- **Issue**: If payout creation fails partway, user sees frozen UI with no error message.

#### CHAT-H1: Typing timeouts not fully cleaned up
- **File**: `components/chat/room-view.tsx:403-448`
- **Issue**: Typing indicator can show "X is typing" forever if cleanup races with subscription error.

#### CHAT-H2: Optimistic messages can duplicate on race
- **File**: `components/chat/room-view.tsx:478-534`
- **Issue**: Optimistic message added before API call; real-time INSERT can race and create duplicate.

#### CHAT-H3: Concurrent upload has no progress indicator
- **File**: `components/drive/upload-modal.tsx:127-182`
- **Issue**: Sequential upload loop with no per-file progress. No abort mechanism.

#### CHAT-H4: Emoji picker cleanup not guaranteed
- **File**: `components/chat/message-list.tsx`
- **Issue**: Dynamic DOM insertion without guaranteed teardown. Memory leak risk.

#### CAL-H1: Event notification memory leak
- **File**: `app/dashboard/calendar/page.tsx:216-274`
- **Issue**: `notifiedStartKeysRef` Set grows unbounded if date parsing fails. `uniqueKey` can be undefined.

#### CAL-H2: Calendar filtering shows partial data silently
- **File**: `app/dashboard/calendar/page.tsx:334-351`
- **Issue**: 4 parallel fetches with no per-source loading/error state. 3/4 failures show partial data.

#### ECON-H1: Missing error toast on expense/income delete
- **File**: `app/dashboard/expenses/page.tsx:306-313`, `app/dashboard/income/page.tsx:308-315`
- **Issue**: Delete failure is completely silent. User doesn't know if delete worked.

#### ECON-H2: No global error handler in API client
- **File**: `lib/api-client.ts`
- **Issue**: No 401 redirect, no 403 handling, no network error interceptor. Every caller must handle these independently.

#### DRIVE-H1: Document editor has no save status indicator
- **File**: `components/drive/document-editor.tsx`
- **Issue**: No "saving"/"saved"/"error" indicator. If save API fails, user doesn't know edits are lost.

---

### Tier 3: Medium (17 issues)

| ID | File | Issue |
|----|------|-------|
| AUTH-M1 | `account/members/page.tsx` | Team fetch error shows empty state, not error UI |
| AUTH-M2 | `api/projects/.../team/route.ts` | No validation of user fields in member response |
| AUTH-M3 | `auth/beta-gate.tsx` | Network errors bypass beta gate in production |
| AUTH-M4 | `auth/auth-form.tsx:166-252` | Signup retry logic duplicated 70+ lines |
| AUTH-M5 | `api/.../permissions/route.ts` | Role tier values not validated against DB |
| BOARD-M1 | `board-tracking/bottleneck-chart.tsx:32` | `.reduce()` on potentially empty array |
| BOARD-M2 | `board/board-dashboard.tsx` | Member list stale after project member changes |
| TMPL-M1 | Templates API | Frontend may not handle 500 from templates API |
| CAL-M1 | `calendar/page.tsx:565-675` | Recurring expenses 403 silently ignored |
| CHAT-M1 | `chat/room-view.tsx:213-232` | "Unknown User" flicker before enrichment |
| CHAT-M2 | `chat/room-view.tsx:450-476` | Typing status broadcasts when tab hidden |
| DRIVE-M1 | `drive/document-editor.tsx` | No retry on save failure |
| DRIVE-M2 | `drive/share-document-modal.tsx` | No confirmation on access revocation |
| ECON-M1 | `expenses/page.tsx` | Browser `confirm()` instead of AlertDialog |
| ECON-M2 | `expenses/page.tsx:132-135` | Category load error not toasted |
| ECON-M3 | `feedback-widget.tsx:45-53` | Token fallback unreliable |
| ECON-M4 | `expenses/page.tsx:117-124` | Permission denied redirect not user-friendly |

---

### Tier 4: Low (12 issues)

| ID | File | Issue |
|----|------|-------|
| AUTH-L1 | `auth/auth-form.tsx` | No password reset flow |
| AUTH-L2 | `invite/[token]/page.tsx:79` | Token format not validated before API call |
| AUTH-L3 | `api/upload-avatar/route.ts` | Stack trace leaked in error response |
| AUTH-L4 | `account/members/page.tsx:91-94` | N+1 query for member counts |
| AUTH-L5 | `invite/[token]/page.tsx:421` | Invitation expiry hardcoded "7 days" |
| CAL-L1 | `calendar/create-event-dialog.tsx` | End time before start time not validated |
| CAL-L2 | `calendar/page.tsx:379-392` | Meeting fallback logic fragile if all times null |
| DRIVE-L1 | `drive/empty-state.tsx` | Same message for empty folder vs empty search |
| ECON-L1 | `expenses/page.tsx:543-547` | Analytics card shows stale data when filtered empty |
| ECON-L2 | `payouts/page.tsx` | No empty state UI |
| ECON-L3 | `ui/toast.tsx` | No explicit auto-dismiss duration |
| ECON-L4 | `feedback-widget.tsx:45-54` | Token resolution swallows errors |

---

## RECOMMENDED FIX ORDER

### Sprint 1: Beta Blockers (Critical)
1. AUTH-C1, AUTH-C3: Fix logout flow
2. ECON-C1: Either implement payouts API or hide from beta
3. BOARD-C1: Add error toasts to drag-drop
4. CHAT-C1: Add real-time subscription error handlers
5. DRIVE-C1: Per-file upload error reporting
6. BOARD-C3: Column reorder failure handling
7. BOARD-C4: Import guard ref reset
8. CAL-C1: Deadline fetch error UI
9. DRIVE-C2: SSR localStorage guard
10. AUTH-C2: Login session verification
11. BOARD-C2, C5: Board fetch error states

### Sprint 2: High Priority
1. ECON-H2: Global API error handler (fixes many issues at once)
2. ECON-H1: Delete error toasts
3. CHAT-H2: Message deduplication
4. BOARD-H1-H4: Board error states
5. CAL-H1-H2: Calendar robustness
6. DRIVE-H1: Save status indicator

### Sprint 3: Polish
- All Medium issues (design system consistency, UX improvements)
- All Low issues (validation, edge cases)
