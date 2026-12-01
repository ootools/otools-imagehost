# ImageHost unified storage

Intent: replace browser-local config/history authority with the host's existing sync-capable records. This follows the user's requested sequential plugin migration, using direct execution and preserving other repositories.

Approaches: retaining localStorage plus mirroring creates two authorities; a whole-history record creates unnecessary cross-device conflicts. Use a singleton configuration record plus independent image-history records. No new database/transport/SDK dependency, no automatic sync activation, no commit/push/release.

- `imagehost.config.v1/settings`: public settings, enabled/default providers and non-secret provider fields; credentials and unsafe endpoint originals only in privateData. Bind private fields to the locally trusted record revision, preserving hidden bytes after external changes. Explicit device confirmation replaces the private fields, never auto-merges them. Upload flushes pending local edits then freshly validates the saved record revision; stale auth is never sent.
- `imagehost.image.v1/<entry id>`: one upload result per record. Explicit deletion uses the displayed revision. Retention is a visible-list limit, not an implicit cross-device delete.
- `imagehost.local.v1/legacy-v1`: localOnly import receipt. Validate legacy config/history completely, then create only absent records, respecting tombstones and preserving original keys. Failed imports remain retryable. No production localStorage writes or unsupported-host fallback.
- No persistent local image files exist today: previews are ephemeral object URLs and upload results are external URLs. Do not silently retain originals or manufacture attachment blobs. Any future persisted local image must use host attachments.
- Preserve the current UI and all provider logic. Async initialization gates writes/uploads; errors stay visible with retry/reload; history save/delete changes visible state only after the result is known. Explicit DEV mock mode uses an isolated in-memory adapter.
- All eight UI languages receive storage/reload/confirmation strings. Automated tests cover secrets, trusted revisions, old-data import/retry/tombstones, paging/resync, CAS and unsaved snapshots; production build/typecheck and existing provider suites must pass. No claim of real upload or physical multi-device acceptance.

Final review refinement: credential-bearing/signed image and page URLs are sanitized in public history; full originals stay in revision-bound owner privateData. History list/add/remove/clear operations share a serial queue so a delayed list cannot resurrect deleted cache entries. IDs match host UTF-8/control constraints, and all legacy result URLs are parsed before any write.
