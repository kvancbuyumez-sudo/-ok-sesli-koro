/**
 * Security Rules Verification Spec (Dirty Dozen Test Cases)
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  actor: 'anonymous' | 'student_1' | 'unverified_admin' | 'admin';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED' | 'ALLOWED';
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Student creating a song is denied',
    actor: 'student_1',
    operation: 'create',
    path: '/songs/song_99',
    payload: { title: 'Test', published: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Student deleting a song is denied',
    actor: 'student_1',
    operation: 'delete',
    path: '/songs/song_1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Student reading another student PII is denied',
    actor: 'student_1',
    operation: 'get',
    path: '/students/student_2',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Student listing all students without ownerUid filter is denied',
    actor: 'student_1',
    operation: 'list',
    path: '/students',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Anonymous listing students is denied',
    actor: 'anonymous',
    operation: 'list',
    path: '/students',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Student privilege escalation on /admins is denied',
    actor: 'student_1',
    operation: 'create',
    path: '/admins/student_1',
    payload: { email: 'x@y.com', fullName: 'Hacker', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Shadow field injection on /students update is denied',
    actor: 'student_1',
    operation: 'update',
    path: '/students/student_1',
    payload: { isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Identity spoofing on /students create is denied',
    actor: 'student_1',
    operation: 'create',
    path: '/students/fake_doc',
    payload: { ownerUid: 'student_2', fullName: 'Spoof' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable createdAt tampering by admin is denied',
    actor: 'admin',
    operation: 'update',
    path: '/songs/song_1',
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'ID poisoning (>128 chars) on /songs create is denied',
    actor: 'admin',
    operation: 'create',
    path: `/songs/${'a'.repeat(160)}`,
    payload: { title: 'Long ID' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unverified admin email spoof is denied',
    actor: 'unverified_admin',
    operation: 'create',
    path: '/songs/s1',
    payload: { title: 'Spoofed Admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Student marking attendance is denied',
    actor: 'student_1',
    operation: 'create',
    path: '/attendance/2026-12-18/entries/student_1',
    payload: { status: 'Var' },
    expected: 'PERMISSION_DENIED',
  },
];
