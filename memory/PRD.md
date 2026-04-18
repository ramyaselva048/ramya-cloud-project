# SecureVault AI — Smart Cloud Storage System

## Problem Statement (original)
Build a production-ready full-stack web app with JWT auth, drag-and-drop file upload
(images/videos/documents), Google-Drive-like dashboard, AI image tagging + unsafe content
detection, SHA256 duplicate detection, file sharing, activity log, dark mode, responsive UI.

## Stack
- Backend: FastAPI + MongoDB (motor), bcrypt + PyJWT auth, Emergent Object Storage for files,
  emergentintegrations (Gemini 2.5 Flash vision) for AI tagging + safety.
- Frontend: React 19 + React Router 7 + Tailwind + shadcn/ui + sonner (toasts) + lucide-react.
- Design: Swiss / high-contrast (Cabinet Grotesk + Satoshi + JetBrains Mono), 4px max radius,
  accent-AI Warning Yellow for tag chips, Signal Red for duplicate/unsafe.

## Architecture
- All backend routes under `/api`. JWT (HS256, 24h) in Bearer header, also accepted as
  `?auth=` query param for `<img src>` previews.
- Files stored in Emergent Object Storage under path `securevault/uploads/{user_id}/{uuid}.{ext}`.
  Database (MongoDB `files` collection) is source of truth with soft-delete flag.
- Duplicate detection via SHA256 per `(user_id, sha256)`. Reuses storage path, marks new
  record `is_duplicate=true`.
- AI tagging kicked off as fire-and-forget `asyncio.create_task` for images; updates
  `ai_tags`, `ai_category`, `is_safe`, `ai_status`.
- Activity log: `upload`, `delete`, `share` events per user.
- Public share: share_id → anonymous read-only access via `/api/share/{share_id}`.

## User Personas
1. **Individual creator** — backs up photos/videos, wants auto-organised tags.
2. **Remote team member** — uploads docs, shares via link with external collaborators.
3. **Privacy-conscious user** — wants to know when content is flagged unsafe + SHA256 integrity.

## Core Requirements (static)
- JWT email/password auth, bcrypt hashing
- Drag-and-drop multi-file upload, per-file progress bar
- 50 MB max, whitelisted MIME types
- Responsive grid + list view, tabs by category, full-text search across name + tags
- Preview modal, download, delete, share toggle (copies link)
- AI image auto-tagging (Gemini 2.5 Flash) + unsafe content flag
- SHA256 duplicate detection with badge
- Activity log, user profile with password change
- Dark / light theme toggle, persisted

## Implemented (2026-02)
- [x] Full auth flow (register / login / me / change-password / logout)
- [x] File upload with progress, dedup, AI tagging pipeline
- [x] Dashboard with tabs, search, grid + list views, storage meter
- [x] File preview modal (image + video + document placeholder)
- [x] Share toggle, public /share/:id page, copy-to-clipboard
- [x] Activity log page
- [x] Profile page (stats, change password, logout)
- [x] Dark mode toggle (class-based, persisted in localStorage)
- [x] Toast notifications (sonner)
- [x] Swiss / high-contrast design system, Cabinet Grotesk + Satoshi + JetBrains Mono
- [x] 23/23 backend pytest cases pass; frontend flows verified end-to-end

## Backlog (P1 / P2)
- P1: Show share URL inline as fallback when navigator.clipboard fails
- P1: Stream downloads directly from Emergent storage (avoid loading into memory)
- P2: Rate limiting + lockout on /auth/login and /auth/register
- P2: Password reset via email (token generation already in playbook)
- P2: Add placeholders inside profile password inputs
- P2: PDF / document inline preview (pdf.js)
- P2: Multi-select + batch delete / share
- P2: Folders or custom tags (user-editable)
- P2: Billing / storage upgrade tiers (Stripe)

## Next Action Items
- Monitor Gemini vision latency in production; if >30s, add retry/backoff
- Add storage-usage warnings at 80% / 95% of quota
- Consider collaborative shares (editable, expiring links)

## Test Credentials
See /app/memory/test_credentials.md (admin@securevault.ai / admin1234)
