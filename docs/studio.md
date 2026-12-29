# Studio

[Back to documentation index](README.md)

The studio edits structured content trees for four archive entity types: `book`, `manuscript`, `audio`, `video`. All studio routes require an active account in the route group `ensure_user_has_role("transcriber,editor,chief_editor,super_admin")`; editor attachments additionally authorize `UserPolicy::transcribe_in_studio`.

## Backend module map

| File | Responsibility |
| --- | --- |
| `src/actions/studio/editor.rs` | `StudioEntity` wrapper/resolution, node loading/ordering, marker rendering, content aggregation, node save transaction, milestone revisions, version summaries/lookup/restore payload |
| `src/actions/studio/full_save.rs` | Marker parsing, hash conflict detection, full-document save over children in one transaction |
| `src/actions/studio/locks.rs` | Node/document lease acquire/heartbeat/release/assert and expired-lock cleanup |
| `src/actions/studio/segments.rs` | Media-only segment create/update/soft-delete, validation, resequencing |
| `src/http/handlers/studio/` | `mod.rs::resume`, `editor.rs`, `nodes.rs`, `segments.rs`, `locks.rs`, `book_contents.rs`, `uploads.rs`, `responses.rs` |
| `resources/js/pages/Studio/`, `resources/js/composables/{studio*,editorStore,useEditorSave,useVersion*,documentLock,mediaStore}.ts`, `resources/js/components/editor/` | Vue workspace, Tiptap editor, locks, saves, versions, media/manuscript reference panes |

## Entities, nodes, and ordering

`StudioEntity` wraps `Book | Manuscript | Audio | Video`. `resolve_entity(type, slug)` filters visible rows (`deleted_at IS NULL`) by slug; `resolve_entity_by_id` filters visible by UUID; `resolve_entity_or_fail` aborts 404. `parse_entity_type` maps URL strings; invalid type aborts 404 (`"نوع الكيان غير صالح."`).

`nodes_for(entity)` returns visible `content_nodes` for entity type/id. Base query orders by `order, created_at`; for media (`audio`, `video`) `sort_nodes` re-sorts by `(start_ms.is_none(), start_ms.unwrap_or(0), order)` — recording order. `find_node(nodes, identifier)` first tries UUID parse/id match, then slug match.

Allowed node kinds (`StudioEntityType::allowed_node_types`, also enforced by DB `chk_content_node_type`):

| Entity | Allowed kinds | Default (`default_node_type`) | Heading level | Visual behavior |
| --- | --- | --- | --- | --- |
| Book | `sub-book`, `volume`, `part`, `bab`, `chapter` | `chapter` | sub-book=1; volume/part=2; bab=3; chapter=4 | container |
| Manuscript | `folio`, `page` | `page` | folio=4; page=4 | marker |
| Audio | `segment` | `segment` | segment=4 | marker |
| Video | `segment`, `scene` | `scene` | segment/scene=4 | marker |

Stored values are kebab-case (`sub-book`, etc.); labels are Arabic (`كتاب فرعي`, `مجلد`, `جزء`, `باب`, `فصل`, `ورقة`, `صفحة`, `مقطع`, `مشهد`).

### Rendered marker contract

`render_node(node)` produces a heading with marker attributes followed by sanitized node content (`sanitize_html`, allowlist tags/attributes, no active URLs or scripts) and a trailing empty paragraph:

```html
<h{level} class="structure-marker" data-segment-link="true" data-id="{node.id}" data-content-hash="{hash-or-empty}" data-type="{node_type.value()}"[ data-start-time="{start_ms/1000}"]>{escaped title}</h{level}>
{node.content()}
<p><br/></p>
```

`branch_content(nodes, root_id)` renders a node + descendants depth-first ordered by `order`. `aggregate_content(nodes, entity_type)` concatenates nodes directly in recording order for media; for books/manuscripts renders roots (parent_id none) recursively by `order`, falling back to flat order if no roots. `ContentNode::content()` returns `content_html` else `plain_text` else `""`.

## Studio page (`GET /studio/{type}/{slug}/{child_id?}`)

Handler `studio::editor::show`:

1. Parses entity type, resolves visible entity by slug (404 if missing), loads ordered nodes.
2. For manuscripts builds `manuscript: ViewerManuscript` and `siblings: Vec<ViewerManuscript>` (same-`work_code` visible siblings filtered by `can_view_restricted`); the studio reference pane keeps showing the Manuscripter in full view as well, while `FullViewSegments` is used for non-manuscript full views.
3. Resolves active node:
   - `child_id` absent or `"full"` -> full view: `content_node=null`, `is_full_view=true`, `active_child_id=null`; `editor_content=full_content`.
   - `child_id` UUID or slug -> finds node (404 `"عقدة المحتوى غير موجودة."`); `is_full_view=false`; `content_node=Some(node)`; `editor_content = node.content()` for media, else `branch_content(nodes, node.id)`.
4. Loads version summaries/count for selected node only.
5. Updates `users.last_studio_type`, `last_studio_slug`, `last_studio_child_id` (child id string or null) for resume.
6. Renders `Studio/Show` with `StudioPageProps`: `entity` (`id`, `entity_type`, `title`, `subtitle`, `original_title`, `copy_symbol`, `slug`, `label`, `is_media`, `duration_ms`, `stream_url`, `file_path`), `nodes` summaries (`id`, `parent_id`, `title`, `slug`, `node_type`, `node_type_label`, `order`, `depth`, `is_leaf`, `start_ms`, `end_ms`, `content_hash`), `content_node`, `editor_content`, `full_content`, `is_full_view`, `active_child_id`, `content_versions`, `content_versions_count`, `node_types` (`{value,label}` from allowed kinds), `visual_map` (`{kind: {tag, behavior, label}}`), `manuscript`, `siblings`, `event_recordings` (visible same-`event_code` recordings for media entities ordered by `copy_symbol`, `id`; empty otherwise), `title` (`"{entity title} | استوديو الكيان"`).

`GET /studio/resume`: if user has valid last type/slug that resolves visibly, redirects `/studio/{type}/{slug}` plus `/{child_id}` when present; else redirects to first visible book `/studio/book/{slug}`; else `/dashboard`.

## Saving a node (`POST /studio/{type}/{slug}/{child_id}/save`)

Input `SaveNodeInput` fields:

| Field | Validation/type | Notes |
| --- | --- | --- |
| `content` | optional JSON value | object with `html`/`json`/`text`, or HTML string |
| `html_content`, `json_content`, `plain_text`, `footnotes` | optional | content fallbacks |
| `title` | optional max 255 | updates node title if different |
| `lock_token` | optional max 100 | **required** for node saves (`require_lock=true`) |
| `document_lock_token` | optional max 100 | ignored on single-node save |
| `save_mode` | optional `one_of("autosave","milestone")` | default `autosave` |
| `summary`, `change_summary` | optional max 1000 | summary fallback `summary.or(change_summary)` |
| `lock_node_id` | optional UUID max 100 | full-save focused node |
| `base_content_hashes` | optional map string->nullable string | full-save optimistic check |
| `segments` | array default [] | each `{id: UUID, title?, json?, footnotes?}` |

`child_id = "full"` delegates to full-document save. Otherwise handler resolves visible entity, finds node by UUID/slug (404), calls `save_node(node, payload, lock_token, mode, user_id, require_lock=true)`. Transaction behavior:

1. `SELECT ... FOR UPDATE` locked node row (404 if absent).
2. If `require_lock` and no token -> 423 `LockConflict { message: "lock_token مطلوب لحفظ هذه العقدة.", locked_by: null, expires_at: null }`.
3. Refuse saves while another user holds an active document lock on the node's entity; if token provided, require user_id else 423 and call `assert_studio_lock(locked.id, user_id, token)` (locks lock row for update, requires holder + unexpired + matching token); without a token (full save non-focused nodes) refuse if another user holds an active node lock.
4. Update title if changed.
5. Resolve plain text: `payload.plain_text`, else `content_json` text flattening, else HTML tag strip, else existing `plain_text`.
6. Compute:
   - `word_count = plain_text.split_whitespace().count()`
   - `char_count = plain_text.chars().count()`
   - `reading_time_minutes = words == 0 ? 0 : ceil(words / 200)`
   - `content_hash = SHA-256(plain_text)` via PostgreSQL `encode(sha256(convert_to($text,'UTF8')),'hex')`
7. Apply `footnotes` into `metadata["footnotes"]` (initializes object if metadata not object); set `is_manually_edited=true`, `last_editor_id=user_id`; conditionally write `content_html`/`content_json`; `locked.refresh()`.
8. If mode `milestone`: `create_milestone` queries latest content revision (`node_type='content_node'` or legacy empty, ordered version desc); if its `content_hash` and `title` both equal the current values returns `None`; otherwise inserts `NodeRevision` with content snapshot/title/counts/change_summary/created_by and stores metadata footnotes in `patch_diff`; DB trigger assigns `version_number`.
9. Success JSON: `{ "message": "تم الحفظ بنجاح", "last_saved": Timestamp, "revision": Option<NodeRevision>, "full_content": aggregate_content(nodes, entity_type) }`.
10. Lock failure -> `423` JSON conflict payload; other errors propagate; DB transaction rolls back.

### Full-document save

Endpoints: `POST /studio/{type}/{slug}/save` (`save_full`) or `POST /studio/{type}/{slug}/{child_id}/save` where `child_id == "full"`.

`FullSavePayload` built from `SaveNodeInput`: `html` from content/object/string/`html_content`; `json_content` from `content.json` or `json_content`; `footnotes`; `segments`; `lock_token`; `lock_node_id`; `document_lock_token` (default `""`); `base_content_hashes` (default empty map); `save_mode`.

Validation and behavior, in order:

1. Empty/whitespace `html` -> `422` JSON `{message: "المحتوى مطلوب.", code: "content_required"}`.
2. `lock_token` present without `lock_node_id` -> `422` `lock_node_required`.
3. `lock_node_id` not among entity children -> `422` `lock_node_mismatch`.
4. For each child, if `base_content_hashes[child.id_string]` exists and is non-empty and differs from `child.content_hash` -> collect stale id; if any -> `409` `{message: "تم تعديل المحتوى من جلسة أخرى. أعد تحميل الصفحة قبل الحفظ.", code: "stale_content", stale_nodes: [...]}`. The same stale check is repeated inside the save transaction after re-reading and locking the child rows.
5. Handler checks `document_lock_token` non-empty -> else returns `423` JSON `{message: "document_lock_token مطلوب لحفظ العرض الكامل.", code: "lock_conflict", locked_by: null, expires_at: null}`.
6. `parse_markers(&html)`:
   - Scans case-insensitively for opening `<h1>`..`<h6>` or `<p>` with whitespace/`>` boundary whose `class` contains a whitespace token starting with `structure-marker` (so `structure-marker` and `structure-marker-text` match).
   - Reads `data-id` (must parse UUID); title = stripped/unescaped inner text (empty -> None); section content = HTML between marker closing tag and next marker opening, with edge `<p><br/></p>` trimmed.
   - If no markers and more than one child -> `422` `no_segments` message.
   - If no markers and exactly one child -> uses whole `html` as that child's HTML content, plus optional `payload.json_content`/`footnotes` attached to frontend segment for that child.
7. Inside one DB transaction: assert document lock for entity (holder+token+unexpired+row lock); loop children:
   - Resolve title from `segments[child.id].title` or marker title; HTML from marker; JSON/footnotes from matching segment; `has_changes = html.some || json.some || title_changed`.
   - Skip unchanged children.
   - Node lock token is passed only when `lock_node_id == child.id`; `save_node(..., require_lock=false)` so document lock covers all children and optional node lock applies to focused node.
   - Collect milestone revisions.
8. If zero updated -> `422` `{message: "لم يتم العثور على تغييرات قابلة للحفظ.", code: "no_changes"}`.
9. Success JSON: `{ "message": "تم الحفظ بنجاح", "updated_count": N, "revisions": [...], "last_saved": Timestamp, "full_content": aggregate_content(...) }`.

Failure responses use `studio/responses.rs::status_json`; lock conflicts use shared `lock_conflict`.

## Nodes and version history

### Add node — `POST /studio/{type}/{slug}/nodes`

`NewContentNode`: `type` (ContentNodeKind), `title` required max 500, `time` optional f64 seconds, `parent_id` optional UUID.

- Type must be in `entity_type.allowed_node_types()` else 422 listing allowed types/labels.
- Parent must be in current entity's `nodes_for` else 422 `"العقدة الأب لا تتبع هذا الكيان."`.
- `time` converted to `start_ms = round(max(0,time)*1000)`; if entity has duration and start > duration -> 422 with duration seconds; if set, `end_ms = start_ms + 10_000`.
- `order = max(order)+1`; slug via `ContentNode::unique_slug(entity_id, title)`; content `<p></p>`/empty plain text.
- Response `{ "message": "تمت إضافة العنصر بنجاح", "node": ContentNode, "redirect": "/studio/{type}/{slug}/{node.id}" }`.

### Versions

- `GET /studio/{type}/{slug}/{child_id}/versions`: returns `{ contentVersions: VersionSummary[], contentVersionsCount: i64 }`; summaries filter content revisions only, descending version, limit 50; fields `version_number`, `created_at`, `change_summary`, `title`, `word_count`, `char_count`, `content_hash`.
- `GET .../versions/{version_number}`: 404 if missing; returns snapshot: `version_number`, `created_at`, `change_summary`, `title`, `content_html`, `content_json`, `plain_text`, `word_count`, `char_count`, `content_hash`.
- `POST .../versions/{version_number}/restore`: input `RestoreVersionInput { lock_token: Option<String> max 100 }`; resolves node/revision; calls `save_node(node, restore_payload(revision), lock_token, SaveMode::Milestone, Some(user.id), require_lock=true)`; `restore_payload` restores title, HTML/JSON/plain text and footnotes; the restore records a new milestone revision with summary `"استرجاع الإصدار N"`; success `{ "message": "تم استرجاع النسخة بنجاح", "restored_content": Option<String>, "version_number": N }`; lock failure returns 423 JSON.

### Book-children API

- `POST /api/book-children/{id}/save`: `id` parsed UUID (404 invalid/missing/soft-deleted); input `SaveBookChild`: `content_blocks: Option<Value>` -> `content_json`; `content_html`; `plain_text`; `title` max 255; `summary`/`change_summary` max 1000; `lock_token` max 100; `save_mode` one_of. Uses `save_node(..., require_lock=true)`. Response `{ "message": "Saved", "revision": Option<NodeRevision> }`; lock conflict 423.
- `POST /api/book-children/{id}/restore/{version?}`: `RestoreBookChild` input `lock_token` max 100, `version: Option<i32>`. Uses route version or input version, else `latest_version(node.id)`; missing revision 404 `"الإصدار المطلوب غير موجود."`; requires node lock; success `{ "message": "Restored", "version_number": revision.version_number }`.

## Media segments (`/api/segments`)

Only `audio`/`video` entity types allowed; other types 422 `"المقاطع متاحة للصوتيات والمرئيات فقط."`.

Inputs: `store` (`NewSegment`): `entity_id` UUID, `entity_type` StudioEntityType, `title` required max 255, `start_time`/`end_time` optional f64 min 0. `update`: same entity fields, `title` optional max 255, times optional min 0. `destroy`: `entity_id`, `entity_type`.

- `create_segment`: resolves visible media entity by id (404), defaults start 0, end = start+10s when omitted; validates start/end within `duration_ms` when set (422 with duration seconds); start <= end (422 `"وقت نهاية المقطع يجب ألا يسبق وقت بدايته."`); unique slug from entity+title; order = max+1; creates node with `node_type = entity.default_node_type()` (`segment` audio, `scene` video), content `<p></p>`, plain `""`; resequences all visible nodes for entity sorted by recording order `1..n` inside one transaction; returns `StatusCode::CREATED` + `{ "message": "تم إنشاء المقطع بنجاح", "segment": ContentNode }`.
- `update_segment`: resolves segment by id+visible+entity (404) inside one transaction; validates first, then updates title/start/end with 0.001sec conversion via `milliseconds`; validates end >= start and within duration; start updated only if old is none or differs by >100ms; end updated if differs; resequences; handlers reject mutations when another user holds the entity document lock or the segment's node lock (423); returns `{ "message": "تم تحديث المقطع بنجاح", "segment": ContentNode }`.
- `destroy_segment`: resolves; sets `deleted_at = now`; resequences remaining in one transaction; returns `{ "message": "تم حذف المقطع بنجاح" }`.

## Editing locks

Lease lengths: `LOCK_TTL_SECONDS = 45`, `LOCK_HEARTBEAT_SECONDS = 30`; tokens random 64 chars. Nodes keyed by `node_id` PK in UNLOGGED `studio_locks`; documents unique per `(entity_type, entity_id)` in UNLOGGED `document_locks`.

### Endpoints

| Endpoint | Body | Success | Conflict/errors |
| --- | --- | --- | --- |
| `POST /api/studio/locks` | `{node_id}` | `LockPayload {lock_token, expires_at, heartbeat_interval}` | 423 with `locked_by`/`expires_at` if held by another active user |
| `POST /api/studio/locks/{node_id}/heartbeat` | `{lock_token}` required max 100 | renewed `LockPayload` | 423 missing/expired/wrong holder/token |
| `DELETE /api/studio/locks/{node_id}` | `{lock_token}` | `204 No Content` | 423 if missing or not held |
| `POST /api/document-locks` | `{entity_type, entity_id}` | `DocumentLockPayload` (adds `scope:"document"`, `entity_type`, `entity_id`) | 404 if visible entity not found; 423 held by other |
| `POST /api/document-locks/{entity_type}/{entity_id}/heartbeat` | `{lock_token}` | renewed payload | 404 if entity missing (handler resolves before service); 422 invalid entity id; 423 conflict |
| `DELETE /api/document-locks/{entity_type}/{entity_id}` | `{lock_token}` | `204` | 422 invalid id; 423 conflict |

Acquisition semantics (`acquire_*_lock` inside DB transaction, row `FOR UPDATE` or create):

- If row exists and `expires_at > now`: same user renews expiry and keeps token; other user returns `423` conflict (`"العقدة أو المستند محجوز لمستخدم آخر حالياً."`) with holder id/expiry.
- If absent or expired: creates/replaces row with new random token, `locked_at=now`, `expires_at=now+45s`; expired old holder loses it (test `tests/studio_locks.rs` uses `app.travel(46.seconds())` and takeover).
- Heartbeat requires matching user_id, token, and unexpired expiry; otherwise conflict (missing or held-by owner details).
- Release deletes row only when user+token match; otherwise 423.
- `assert_*_lock` inside save transactions locks row `FOR UPDATE` and verifies `is_held_by(user, token)` (ownership + unexpired).
- Cleanup (`studio:cleanup-locks`): calls SQL `cleanup_orphaned_locks()` returning node-lock deletion count (expired or deleted users), deletes expired `document_locks` via `is_expired()`; returns `(node_count, doc_count)`. Scheduled every minute.

## Studio uploads

`POST /studio/uploads` (`studio::uploads::store`): input `UploadAttachment` authorized `UserPolicy::transcribe_in_studio`, `file` required/file/max 10240 KB/MIME allowlist `jpg`, `jpeg`, `png`, `webp`, `gif`, `pdf`, `docx`; stores on public disk under `uploads/{user_id}`; returns `StoredAttachment {url, path, mime, size, name}`. Route also inside studio role group.

## Frontend workspace behavior

- `pages/Studio/Show.vue` forwards `StudioPageProps` to `StudioLayout.vue` (full-screen RTL; no `AppLayout`).
- `StudioLayout` loads editor/media/manuscript stores; acquires/releases node and document locks through `useStudioLock`/`useDocumentLock` (module-level shared refs and single heartbeat timers, keepalive release with 1500ms timeout); runs `useEditorSave({autoStart:true})` (30s autosave of dirty non-ephemeral nodes and best-effort flush on dispose); controls save mode (`autosave`/`milestone`), summary, navigation, add-node flow (`useStudioContentProcess` POST `/studio/{type}/{slug}/nodes` then reload listed props), version history panel, media deletion reload (`reloadAfterMediaDeletion` reloads studio props only), and media player loading. acquires/releases node and document locks through `useStudioLock`/`useDocumentLock` (module-level shared refs and single heartbeat timers, keepalive release with 1500ms timeout); runs `useEditorSave({autoStart:true})` (30s autosave of dirty non-ephemeral nodes and best-effort flush on dispose); controls save mode (`autosave`/`milestone`), summary, navigation, add-node flow (`useStudioContentProcess` POST `/studio/{type}/{slug}/nodes` then reload listed props), version history panel, media deletion reload (`reloadAfterMediaDeletion` reloads studio props only), and media player loading.
- `useEditorStore` holds document state/content/title snapshots/hashes/revisions/save mutex; dirty state tracks both content and title; in-flight saves snapshot the saved HTML/title so edits made during the request stay dirty; `useEditorSave` calls `save({mode:'autosave', silent:true})` and waits for in-flight saves when flushing; `StudioLayout` flushes before navigation and before releasing locks during teardown; `useVersionSummaries` fetches `/versions`; `useVersionHistory` previews/restores with matching lock requirement.
- `components/editor/EditorSurface.vue` mounts Tiptap with StarterKit + custom `CustomHeading`/`CustomParagraph` (round-trips `class`, `data-id`, `data-type`, `data-segment-link`, `data-start-time`, `data-content-hash`), `TextAlign` (right/center/left/justify, default right), placeholder, `SegmentLink`, footnote mark/store, heritage poetry and Quranic verse nodes/modals, file attachment node, drag/drop upload + handle, slash command extension/menu, bubble/floating menus, toolbar groups (`BlockGroup`, `DocumentGroup` export, `FormattingGroup`, `HeritageGroup`, `HistoryGroup`, `InsertGroup`, `ListGroup`, `ScientificGroup`, `StructureGroup`, `TextAlignGroup`), and export dialog producing HTML/JSON/text from an editor snapshot.
- `fullView/splitFullView.ts` splits a ProseMirror doc at heading/paragraph markers (`structure-marker`, `structure-marker-text`, legacy `segmentLink`) used by `FullViewSegments.vue` and full saves; footnote JSON/bodies helpers strip/inject footnote bodies around saved segment/document JSON.
- The studio API client (`studioApi.ts`) attaches the XSRF header, uses same-origin credentials, supports abort signals/keepalive, and surfaces `StudioApiError` payloads used for lock/stale/no-segment messages.

## Error codes summary

| Status/code | Where |
| --- | --- |
| `423 lock_conflict` | Lock endpoints, node/version/restore/book-child saves, full save missing/stale doc lock, lock conflict JSON `{message, code:"lock_conflict", locked_by, expires_at}` |
| `409 stale_content` | Full save `base_content_hashes` mismatch with `stale_nodes` array |
| `422 content_required` / `lock_node_required` / `lock_node_mismatch` / `no_segments` / `no_changes` | Full save validation/rejection codes |
| `422` validation errors | Invalid node type/parent/time, segment bounds/type, upload rules, generic input validation |
| `404` | Unknown type/slug/node/version/entity/segment/attachment or soft-deleted entity |
| `403`/`401`/redirect | Role middleware, inactive account, missing Permissions for `transcribe_in_studio` |

## Tests

`tests/studio.rs` (36 test functions) covers role access, editor props/visual map/manuscript payload, media ordering/playback fields, lock-required saves, milestones, stale/other-user locks, version list/preview/restore, full-view split/save + rollback on stale focused lock, book-child API, node creation/order, segment duration rejection, last-position resume, upload validation/limits, full child route, version-type filtering, lock scoping. `tests/studio_locks.rs` (7 tests) covers acquire/renew/release, expiry takeover, document locks per entity, entity validation, non-studio denial, heartbeat entity check, cleanup. `tests/segments.rs` (10 tests) covers CRUD/resequence/bounds/scope/roles/validation.
