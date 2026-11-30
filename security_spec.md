# Firestore Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants

1. **Default Deny**: Any path not explicitly matched (`/admins/{userId}`, `/public_config/{docId}`, `/cloud_backups/{backupId}`) must reject all reads and writes.
2. **Verified Admin Identity**: Only verified administrators (`request.auth.token.email == "alamin7598@gmail.com" && request.auth.token.email_verified == true` OR an existing doc at `/admins/$(request.auth.uid)`) may write to `/public_config/{docId}` or create/delete `/cloud_backups/{backupId}`. Unverified emails (`email_verified == false`) must ALWAYS be rejected.
3. **No Self-Assigned Roles**: Only the verified bootstrapped owner (`alamin7598@gmail.com`) may create, update, or delete `/admins/{userId}` documents; no user can self-assign `role: "admin"`.
4. **Public Config Isolation**: `/public_config/{docId}` allows single-document `get` (with `isValidId(docId)`) for public website rendering, forbids collection `list`, and stores strictly sanitized public website maps/lists (no client/student/lead PII or API secrets).
5. **Owner-Scoped Cloud Backups & Secure List**: `/cloud_backups/{backupId}` strictly isolates `get` to owner or admin and enforces `allow list: if isSignedIn() && isVerified() && resource.data.ownerId == request.auth.uid;` without any `get()`/`exists()` inside `allow list`.
6. **Immutable Ownership & Temporal Integrity**: `ownerId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
7. **Strict Schema & Bounds**: Every string field enforces `.size()` limits, every list enforces `.size() <= MAX` and validates element 0 when non-empty, every ID enforces `^[a-zA-Z0-9_-]+$` (`<= 128`), and every create/update rejects shadow/unknown keys via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Path | Operation | Malicious Payload / Context | Expected Result |
|---|-------------|-----------|-----------------------------|-----------------|
| 1 | `/admins/attacker_uid` | `create` | Non-bootstrap user sets `{ email: "attacker@evil.com", role: "admin", createdAt: request.time, updatedAt: request.time }` | `PERMISSION_DENIED` |
| 2 | `/admins/uid_1` | `create` | Unverified spoofed token (`email: "alamin7598@gmail.com", email_verified: false`) creates admin doc | `PERMISSION_DENIED` |
| 3 | `/admins` | `list` | Signed-in user attempts to list all admin email addresses | `PERMISSION_DENIED` |
| 4 | `/public_config/site` | `create` | Shadow field injection: valid config + `{ isSuperAdmin: true }` | `PERMISSION_DENIED` |
| 5 | `/public_config/site` | `update` | Identity spoofing: admin sets `updatedBy: "other_user_uid"` | `PERMISSION_DENIED` |
| 6 | `/public_config/site` | `update` | Value poisoning: admin sets `brandName: "A".repeat(500)` or `version: "1"` | `PERMISSION_DENIED` |
| 7 | `/public_config` | `list` | Anonymous or signed-in user attempts to scrape all documents in `/public_config` | `PERMISSION_DENIED` |
| 8 | `/public_config/../../evil$id` | `get` / `create` | ID poisoning with invalid characters / >128 byte ID | `PERMISSION_DENIED` |
| 9 | `/cloud_backups/bk_1` | `create` | Identity spoofing: sets `ownerId: "victim_uid"` while authenticated as `"attacker_uid"` | `PERMISSION_DENIED` |
| 10 | `/cloud_backups/bk_1` | `create` | Forged timestamp: sets `createdAt: Timestamp(2020-01-01)` instead of `request.time` | `PERMISSION_DENIED` |
| 11 | `/cloud_backups/bk_1` | `update` | Immortal field mutation: attempts to change `ownerId` or `createdAt` during update | `PERMISSION_DENIED` |
| 12 | `/cloud_backups` | `list` | Signed-in non-owner queries `/cloud_backups` without `where('ownerId', '==', uid)` | `PERMISSION_DENIED` |
