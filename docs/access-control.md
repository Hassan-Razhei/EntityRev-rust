# Access Control

[Back to documentation index](README.md)

## Authentication flow

Authentication uses the framework session guard configured in `src/app.rs`: `auth.session::<model::Users<User>>()`. `User` implements `Authenticatable`; passwords are hashed (`PasswordHash`), serialization skips `password` and `remember_token`, and `remember_token` supports remember-me login.

### Public auth routes

| Flow | Behavior |
| --- | --- |
| `GET /login` (`login::show`) | Guest-only (`RedirectIfAuthenticated`); renders `Auth/Login` with `login_url="/login"`, `status=null` |
| `POST /login` (`login::store`) | `LoginForm`: `email` required email, lowercase transform; `password` required `Password`; `remember` default false. Validates credentials via `auth.validate`; invalid credentials add `email` validation error `"The provided credentials do not match our records."`. If user `is_active=false`, rejects with email validation error `"تم تجميد هذا الحساب من قبل إدارة المنظومة. يرجى مراجعة إدارة الأرشيف."`. Success logs in with remember flag and redirects to intended URL or `/dashboard` |
| `GET /register` (`register::show`) | Guest-only; renders `Auth/Register` with `register_url`, `login_url` |
| `POST /register` (`register::store`) | `RegisterForm`: `name` required max 255; `email` required email max 255 unique `users.email` lowercased; `password` required password confirmed. Creates user from model defaults (`role=guest`, `is_active=true`), logs in, redirects `/dashboard` |
| `POST /logout` (`login::destroy`) | Requires `Authenticate`; logs out, calls Inertia `clear_history()`, redirects `/` -> `/login` |

Frozen accounts (`is_active=false`) are also blocked on every authenticated route by `ensure_user_is_active`: it logs the session out and aborts `403` with `"تم تجميد هذا الحساب من قبل إدارة المنظومة. يرجى مراجعة إدارة الأرشيف."`.

No password-reset, email-verification, or personal-access-token routes are registered in `src/routes/web.rs`; related tables exist in the imported schema.

### Shared Inertia auth props

`src/http/middleware/handle_inertia_requests.rs` shares:

```json
{
  "name": "<APP_NAME>",
  "status": "<flash session status or null>",
  "auth": {
    "user": {
      "id": "uuid",
      "name": "string",
      "email": "string",
      "role": "editor",
      "role_label": "محرر الاستوديو والوسائط",
      "role_weight": 50,
      "badge_color": "bg-teal-500/10 ...",
      "is_active": true,
      "can": {
        "access_studio": true,
        "curate_metadata": true,
        "publish": false,
        "system_commands": false,
        "manage_backups": false,
        "view_audit_logs": false,
        "view_restricted": true,
        "soft_delete": false,
        "force_delete": false
      }
    }
  }
}
```

For guests `auth.user` is `null`. `force_delete` is `can_manage_system()` (super admin). The middleware also enables encrypted Inertia history (`configure` -> `encrypt_history(true)`) and maps errors to the `Error` page. `tests/rbac.rs` asserts exact sharing/capabilities for all roles and absence of `password`/`remember_token`.

## Roles and hierarchy

`UserRole` (`src/models/user.rs`) defines 12 roles with Arabic labels, hierarchy weights, sector labels, and Tailwind badge classes:

| Role | Label | Weight | Sector |
| --- | --- | --- | --- |
| `super_admin` | مدير النظام الشامل | 100 | القطاع الإداري والتقني |
| `system_auditor` | مدقق ومراقب النظام | 80 | القطاع الإداري والتقني |
| `backup_operator` | مشغل النسخ الاحتياطي والتخزين | 75 | القطاع الإداري والتقني |
| `chief_editor` | رئيس التحرير والاعتماد | 70 | قطاع الاستوديو والتحرير |
| `editor` | محرر الاستوديو والوسائط | 50 | قطاع الاستوديو والتحرير |
| `academic_reviewer` | محكّم ومراجع علمي | 45 | القطاع الأكاديمي والبحثي |
| `cataloger` | مفهرس البيانات الوصفية | 35 | قطاع الاستوديو والتحرير |
| `transcriber` | ناسخ ومفرّغ النصوص | 30 | قطاع الاستوديو والتحرير |
| `verified_researcher` | باحث أكاديمي موثّق | 25 | القطاع الأكاديمي والبحثي |
| `researcher` | باحث مسجل | 20 | القطاع الأكاديمي والبحثي |
| `subscriber` | مشترك خدمات | 15 | قطاع الزوار والخدمات |
| `guest` | زائر عام | 0 | قطاع الزوار والخدمات |

`User` helpers: `is_super_admin()`, `has_role()`, `has_any_role()`, `is_at_least()` (weight comparison), and capability wrappers (`can_access_studio`, `can_curate_metadata`, `can_publish`, `can_manage_system`, `can_manage_backups`, `can_view_audit_logs`, `can_view_restricted`, `can_export_citations`, `can_upload_media`, `can_review_academically`, `can_soft_delete`).

## Role capability helpers

| Helper | Allowed roles (explicit sets in `UserRole`) |
| --- | --- |
| `can_access_studio` | `super_admin`, `chief_editor`, `editor`, `transcriber` |
| `can_curate_metadata` | `super_admin`, `chief_editor`, `editor`, `cataloger` |
| `can_publish` | `super_admin`, `chief_editor` |
| `can_manage_system` | `super_admin` |
| `can_manage_backups` | `super_admin`, `backup_operator` |
| `can_view_audit_logs` | `super_admin`, `system_auditor` |
| `can_view_restricted` | `super_admin`, `system_auditor`, `chief_editor`, `editor`, `academic_reviewer`, `verified_researcher` |
| `can_export_citations` | `super_admin`, `chief_editor`, `editor`, `academic_reviewer`, `verified_researcher`, `subscriber` |
| `can_upload_media` | `super_admin`, `chief_editor`, `editor` |
| `can_review_academically` | `super_admin`, `chief_editor`, `academic_reviewer` |
| `can_soft_delete` | `super_admin`, `chief_editor` |

## UserPolicy: operations and full role matrix

`UserPolicy` has 14 operational abilities (`UserPolicy::OPERATIONS`) plus `delete_audit_log` and `update_audit_log`. `before(user, ability)` returns `true` for `super_admin` except for the two audit-log abilities (which always return `false` even for super admin). `UserPolicy::allows(user, operation)` evaluates named operations (used by the 168-combination test in `tests/rbac.rs`: 12 roles × 14 operations).

### Operation matrix (`✓` allowed, `—` denied)

| Role | browse | stream | notes | export | restricted | studio | curate | upload | review | publish | delete | backups | audit | system |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `super_admin` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| `system_auditor` | ✓ | ✓ | ✓ | — | ✓ | — | — | — | — | — | — | — | ✓ | — |
| `backup_operator` | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | ✓ | — | — |
| `chief_editor` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — |
| `editor` | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — |
| `academic_reviewer` | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | ✓ | — | — | — | — | — |
| `cataloger` | ✓ | ✓ | ✓ | — | — | — | ✓ | — | — | — | — | — | — | — |
| `transcriber` | ✓ | ✓ | ✓ | — | — | ✓ | — | — | — | — | — | — | — | — |
| `verified_researcher` | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — |
| `researcher` | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — | — |
| `subscriber` | ✓ | ✓ | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — |
| `guest` | ✓ | ✓ | — | — | — | — | — | — | — | — | — | — | — | — |

Column keys: `browse` = `browse_catalog`; `stream` = `stream_media`; `notes` = `save_research_notes`; `export` = `export_citations`; `restricted` = `view_restricted_drafts`; `studio` = `transcribe_in_studio`; `curate` = `curate_metadata`; `upload` = `upload_media`; `review` = `review_academically`; `publish` = `publish_entity`; `delete` = `soft_delete_records`; `backups` = `manage_backups_storage`; `audit` = `view_audit_logs`; `system` = `manage_system_commands`.

### Operation implementation and current enforcement

| Policy ability | Rule | Current handler/route usage |
| --- | --- | --- |
| `browse_catalog` | Always true (guest included) | Policy matrix/definitions; no direct handler call |
| `stream_media` | Always true | Policy matrix; `/stream/*` routes are public with path guards |
| `save_research_notes` | Any authenticated non-`guest` | `notes::create` / `NewNote` validation |
| `export_citations` | `can_export_citations` | Policy matrix only; no citation export handler found |
| `view_restricted_drafts` | `can_view_restricted` | Policy matrix; readers/handlers use `can_view_restricted()`/`can_read()` directly |
| `transcribe_in_studio` | `can_access_studio` | `studio/uploads.rs` attachment validation; studio route role group |
| `curate_metadata` | `can_curate_metadata` | Library create/edit/store/update inputs & handlers, uploads, series/collection attach |
| `upload_media` | `can_upload_media` | Policy matrix; entity upload handlers currently authorize `curate_metadata` instead |
| `review_academically` | `can_review_academically` | Policy matrix only; no dedicated review route found |
| `publish_entity` | `can_publish` | Policy matrix; exposed as `auth.user.can.publish`; no dedicated publish endpoint found |
| `soft_delete_records` | `can_soft_delete` | Resource destroy, all bulk destroy, author restore |
| `manage_backups_storage` | `can_manage_backups` | Policy matrix + `auth.user.can.manage_backups`; no backup/storage admin routes found (system file browser uses super-admin check) |
| `view_audit_logs` | `can_view_audit_logs` | Audit route group `super_admin,system_auditor`; capability shared for nav |
| `manage_system_commands` | `can_manage_system` | `system.rs` re-checks `user.can_manage_system()`; route group `super_admin` |
| `delete_audit_log` | Always false | Immutable audit ability; tests assert super admin cannot |
| `update_audit_log` | Always false | Immutable audit ability; tests assert super admin cannot |

`CommentPolicy` (`comment.rs`) and `NotePolicy` (`note.rs`) use `before(user) => user.is_super_admin().then_some(true)` and allow update/delete only when `user.id == owner.user_id`. Private notes are additionally filtered in list and `show` (404 for non-owner/non-super-admin). Creating comments requires authentication (route + `#[validate(authenticated)]`), valid visible target entity, and parent (if any) visible on same entity; creating notes requires `save_research_notes`.

## Route middleware groups

`src/routes/web.rs`:

| Group | Middleware chain | Routes |
| --- | --- | --- |
| General web | framework `web` incl. `HandleInertiaRequests` | `/`, `/stream/*`, public `/reader/...`, fallback |
| Guest pages | `RedirectIfAuthenticated` | `/login` GET/POST, `/register` GET/POST |
| Logout | `Authenticate` | `POST /logout` |
| Main authenticated | `Authenticate` + `ensure_user_is_active` | `/dashboard`, `/search`, `/uploads/*`, `/reader/{type}/{slug}/search`, `/api/reader/position`, `/books/{book}/reader/{child_id?}`, all library/resources CRUD, bulk/extra deletion routes, `/comments`, `/notes`, and nested role groups below |
| Audit (nested) | `ensure_user_has_role("super_admin,system_auditor")` | `/activities`, `/activities/{activity}`, `/deletions`, `/deletions/{deletion}` |
| Studio (nested) | `ensure_user_has_role("transcriber,editor,chief_editor,super_admin")` | `/studio/*`, `/api/book-children/*`, `/api/segments*`, `/api/studio/locks*`, `/api/document-locks*` |
| Super admin (nested) | `ensure_user_has_role("super_admin")` | `/superadmin/dashboard`, `/system/commands` (redirect), `/api/system/run-command`, `/api/system/list-files` |

`ensure_user_has_role` behavior (`src/http/middleware/role.rs`): trims comma-separated allow-list; if unauthenticated, returns JSON `401` with `"يجب تسجيل الدخول أولاً للوصول إلى هذا القسم."` when `request.wants_json()`, else redirects `/login`; disallowed role returns `403` with `"عذراً، ليس لديك الصلاحية الكافية للوصول إلى هذا القسم. رتبتك الحالية هي: {label}."`.

`ensure_user_is_active` behavior: only acts when an authenticated user exists and `!user.is_active`; logs out and aborts `403` (Arabic freeze message). Nested role groups inherit this check because they are inside the main authenticated group.

## Restricted content rules

| Surface | Behavior when `is_restricted=true` |
| --- | --- |
| Library show pages (books/manuscripts/audios/videos) | `403` unless `user.can_view_restricted()` (`"هذا الكتاب مقيّد الوصول."` / `"هذه المخطوطة مقيّدة الوصول."` / `"هذا التسجيل الصوتي مقيّد الوصول."` / `"هذا التسجيل المرئي مقيّد الوصول."`) |
| Public reader `/reader/{type}/{slug}` | `can_read(entity, user)`; requires logged-in user with `can_view_restricted()` else `404` `"المصدر غير موجود."` (guests allowed only for non-restricted) |
| Authenticated book reader `/books/{book}/reader/{child_id?}` | Route requires login; reader render still applies `can_read` (404 if restricted & denied) |
| Reader search `/reader/{type}/{slug}/search` | Requires auth; checks `can_read`; denied returns `404` |
| Reader save position `/api/reader/position` | Resolves visible entity; checks `can_read`; denied returns `404` |
| Manuscript viewer `/manuscripts/{manuscript}/viewer` | `403` `"هذه المخطوطة مقيّدة الوصول."` if restricted & user lacks clearance; sibling copies also filter restricted manuscripts unless cleared |
| Media stream `/stream/*` | Public file endpoint with path/canonical traversal guards; does not check entity restrictions itself |

## System tool security

- `POST /api/system/run-command` and `POST /api/system/list-files` are inside the `super_admin` route group and handlers call `ensure_system_admin` (`user.can_manage_system()`), returning `403` `"عذراً، هذه العملية متاحة لمدير النظام الشامل فقط."` otherwise.
- Command input must parse through `SystemCommand::parse` (only `cache:clear`, `migrate:status`, `route:list`, `db:seed`, `inspire`); unknown returns `422`; no shell/process execution of user text.
- File browser root is `storage/app` under app base path; `..` components rejected `422`; canonical target must stay inside root; symlink entries resolving outside are skipped; non-directory -> 422, unreadable -> 403, missing -> 404.

## Frontend gating

`resources/js/layouts/navigation.ts` and pages use shared `auth.user.can`:

- `can.access_studio` -> studio group link `/studio/resume`.
- `user.role === 'super_admin'` -> cockpit link.
- `can.view_audit_logs` -> activities/deletions links.
- `can.soft_delete` -> bulk-delete UI (`useBulkSelection`).
- `can.system_commands` -> dashboard cockpit shortcut.
- `user.role_weight`, `badge_color`, `role_label` displayed in dashboard profile.
- `Editor`/`Studio` UI shows lock conflicts/status; server enforces lease ownership.

Frontend checks are UX-only; every mutating route re-authorizes on the server.
