const MESSAGES: Record<string, string> = {
  unavailable: 'No connection. Nothing was saved, so try again when you are online.',
  'permission-denied': 'Your account is not allowed to do this.',
  'storage/unauthorized': 'Your account is not allowed to open or upload files.',
  'storage/retry-limit-exceeded': 'The upload timed out. Check your connection and try again.',
  'storage/object-not-found': 'This file is no longer there.',
  'auth/network-request-failed': 'No connection. Check your internet and try again.',
};

export function friendlyError(e: unknown): string {
  const code = typeof e === 'object' && e && 'code' in e ? String(e.code) : '';
  if (MESSAGES[code]) return MESSAGES[code];
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Please try again.';
}
