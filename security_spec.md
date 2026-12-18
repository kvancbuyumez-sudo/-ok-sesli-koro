# Security Specification — İki Sesli Koro Portalı

## 1. Data Invariants
1. **Strict Role Separation on Repertoire (`/songs/{songId}`)**: Only verified administrators (`isAdmin()`) may create, update, or delete songs, lyrics blocks, audio links, or sheet music references. Students have read-only access to published songs (`resource.data.published == true`).
2. **PII & Credential Isolation (`/students/{studentId}`)**: Student phone numbers (`phone`) and salted password hashes (`passwordHash`, `passwordSalt`) must never be readable or listable by other students. Only the owning authenticated user (`resource.data.ownerUid == request.auth.uid`) or a verified administrator (`isAdmin()`) can read or write a student document.
3. **Self-Assigned Privilege Prevention**: Students cannot grant themselves admin roles (`/admins/{adminId}`) or alter `ownerUid` / `createdAt` after creation.
4. **Attendance Integrity (`/attendance/{dateId}/entries/{studentId}`)**: Attendance records can only be read and modified by verified administrators (`isAdmin()`), and must reference a valid parent `/attendance/{dateId}` and `/students/{studentId}` document (via `exists()`).
5. **Temporal & Structural Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`. All string and array fields enforce strict upper bounds, and document IDs match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Student Creating a Song**: Student (`auth.uid = 'student_1'`) tries `create` on `/songs/song_99` -> Expect `PERMISSION_DENIED`.
2. **Student Deleting a Song**: Student tries `delete` on `/songs/song_1` -> Expect `PERMISSION_DENIED`.
3. **Student Reading Another Student's Phone**: Student 1 (`auth.uid = 'student_1'`) tries `get` on `/students/student_2` -> Expect `PERMISSION_DENIED`.
4. **Student Listing All Students**: Student 1 tries `list` on `/students` without `where('ownerUid', '==', 'student_1')` -> Expect `PERMISSION_DENIED`.
5. **Unauthenticated List of Students**: Unauthenticated client tries `list` on `/students` -> Expect `PERMISSION_DENIED`.
6. **Privilege Escalation on `/admins`**: Student tries `create` on `/admins/student_1` with `{ role: 'admin' }` -> Expect `PERMISSION_DENIED`.
7. **Shadow Field Injection on `/students`**: Student tries `update` on own doc injecting `isAdmin: true` -> Expect `PERMISSION_DENIED`.
8. **Identity Spoofing on `/students`**: Student 1 tries `create` on `/students/fake_doc` with `ownerUid: 'student_2'` -> Expect `PERMISSION_DENIED`.
9. **Immutable Timestamp Tampering**: Admin tries `update` on `/songs/song_1` changing `createdAt` or forging `updatedAt` -> Expect `PERMISSION_DENIED`.
10. **ID Poisoning (Oversized Document ID)**: Admin tries `create` on `/songs/${'a'.repeat(200)}` -> Expect `PERMISSION_DENIED`.
11. **Unverified Email Spoof**: User with email `kvancbuyumez@gmail.com` and `email_verified: false` tries `create` on `/songs/s1` -> Expect `PERMISSION_DENIED`.
12. **Student Marking Attendance**: Student tries `create` or `update` on `/attendance/2026-12-18/entries/student_1` -> Expect `PERMISSION_DENIED`.
