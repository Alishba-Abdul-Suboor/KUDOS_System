# Kudos System Specification

**Status:** Approved
**Process:** Spec-driven development — this document was reviewed and refined by the developer (acting as architect) before any implementation began. It reflects the final, approved version, including the content moderation additions made during review.

## Original Request

> "Create a feature for our internal web app that allows users to give 'kudos' to their colleagues. A user should be able to select another user from a list, write a short message of appreciation, and submit it. There should also be a public feed on the main dashboard where all recently submitted kudos are visible."

## Functional Requirements

### User Stories

1. As a user, I can select another colleague from a list.
2. As a user, I can write a short message of appreciation (max 500 characters).
3. As a user, I can submit the kudos, which is stored with a timestamp.
4. As a user, I can view a public feed on the dashboard showing recently submitted kudos, newest first.
5. As a user, I cannot give kudos to myself.
6. **(Added during review) As an administrator, I can view all submitted kudos (including hidden ones) and hide or delete any that are inappropriate, spam, or duplicate.**

### Acceptance Criteria

- A kudos cannot be submitted without a recipient.
- The message field cannot be empty and cannot exceed 500 characters.
- The public feed shows the most recent kudos first.
- The system detects and blocks likely duplicate submissions (same sender, same recipient, same message text, within a 60-second window) with a clear error rather than a silent failure.
- Only users with an `admin` role can access moderation actions or view hidden kudos.
- "Hiding" a kudos is a soft delete: it disappears from the public feed but the record is preserved in the database for audit purposes.
- When a kudos is hidden, the system records which admin did it, when, and (optionally) a reason.

## Technical Design

### Database Schema

**Users table**
| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| name | string | |
| email | string | |
| role | enum (`user`, `admin`), default `user` | **Added during review** — needed to gate moderation actions |

**Kudos table**
| Field | Type | Notes |
|---|---|---|
| id | UUID (PK) | |
| sender_id | UUID (FK → Users) | |
| recipient_id | UUID (FK → Users) | |
| message | text | max 500 characters |
| created_at | timestamp | |
| is_visible | boolean, default `true` | **Added during review** — false when moderated |
| moderated_by | UUID (FK → Users), nullable | **Added during review** |
| moderated_at | timestamp, nullable | **Added during review** |
| moderation_reason | text, nullable | **Added during review** |

### API Endpoints

| Method | Path | Access | Description |
|---|---|---|---|
| GET | `/api/users` | Any authenticated user | List all users, for the recipient dropdown |
| POST | `/api/kudos` | Any authenticated user | Create a new kudos entry |
| GET | `/api/kudos?limit=&offset=` | Any authenticated user | Paginated public feed (visible kudos only, newest first) |
| GET | `/api/admin/kudos` | Admin only | All kudos, including hidden ones |
| PATCH | `/api/admin/kudos/:id/moderate` | Admin only | Marks a kudos as hidden, recording who/when/why |

### Frontend Components

- `KudosForm` — recipient dropdown, message textarea with live character count, submit button, inline validation errors
- `KudosFeed` — list of recent visible kudos
- `AdminModerationPanel` — visible only to admin users; shows all kudos (including already-hidden ones) with a "Hide" action and reason prompt

### Security Considerations

- Every write and every admin-only read checks the requester's role server-side (not just hidden in the UI).
- Input is validated server-side (length limits, required fields, duplicate detection) — never trust client-side validation alone.
- Moderation is a soft delete, not a hard delete, so no submitted content is unrecoverably destroyed by a moderation action, preserving an audit trail.

*Note: for this exercise, authentication is simplified to identifying the "current user" via a request header, with a user switcher in the UI standing in for a real login flow. A production version of this system would replace that with real authentication (sessions or JWTs) and password-based or SSO login — the API's authorization checks (role lookups, ownership checks) are written so that swap wouldn't change any endpoint's logic, only how the current user is identified.*

### Performance Considerations

- The public feed endpoint is paginated (`limit`/`offset`) rather than returning the entire kudos history at once.
- Duplicate-detection only scans a short recent time window, not the full history, keeping the check cheap as the dataset grows.

### Error Handling

- All validation failures return a 400 with a specific, human-readable error message (not a generic failure).
- Unauthorized access attempts return 401 (not authenticated) or 403 (authenticated but wrong role) rather than a silent no-op.
- Duplicate submissions return 429 with an explanatory message rather than creating a second identical entry.

## Implementation Plan

1. Build the data layer (Users and Kudos records) matching the schema above.
2. Build `GET /api/users` and `POST /api/kudos` (with validation, self-kudos block, and duplicate detection).
3. Build `GET /api/kudos` with pagination, filtered to visible entries only.
4. Build the admin-only endpoints: `GET /api/admin/kudos` and `PATCH /api/admin/kudos/:id/moderate`.
5. Build the frontend: `KudosForm`, `KudosFeed`, and `AdminModerationPanel` (shown conditionally based on role).
6. Wire the frontend to the backend and verify each acceptance criterion manually.
7. Basic responsive styling.

### Testing Strategy

- Manual end-to-end verification of every acceptance criterion (submission, feed ordering, duplicate blocking, length limits, self-kudos block, admin-only access, moderation flow, and that moderated kudos disappear from the public feed).

### Deployment Considerations

- Current implementation uses an in-memory data store for simplicity and zero external dependencies; a production deployment would swap this for a persistent database (e.g. PostgreSQL) without changing any API or frontend logic, since data access is isolated behind a single module.
- Environment-based `PORT` configuration is already in place for straightforward deployment to most Node hosting environments.
