import { GoogleAuthProvider, onAuthStateChanged, signInWithCredential, signOut as firebaseSignOut } from 'firebase/auth';
import { onSnapshot } from 'firebase/firestore';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { joinAsStaff, memberRef } from './db';
import { auth, emulatorHost, isConfigured } from './firebase';
import { googleSignIn, googleSignOut } from './google';
import { clearReminders } from './notifications';
import { isBoss, isOffice } from './roles';
import type { Member } from './types';

export type AuthState =
  | { status: 'loading' | 'unconfigured' | 'signedOut' }
  | { status: 'noAccess'; email: string }
  | { status: 'ready'; member: Member; name: string };

const Context = createContext<AuthState>({ status: 'loading' });
export const useAuth = () => use(Context);
export function useMember(): Member {
  const a = use(Context);
  return a.status === 'ready' ? a.member : { email: '', role: 'staff' };
}
export const useOffice = () => isOffice(useMember().role);
export const useBoss = () => isBoss(useMember().role);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: isConfigured ? 'loading' : 'unconfigured' });

  useEffect(() => {
    if (!isConfigured) return;
    let stopMember = () => {};
    const stopAuth = onAuthStateChanged(auth, (user) => {
      stopMember();
      if (!user) return setState({ status: 'signedOut' });
      const email = (user.email ?? '').toLowerCase();
      if (!email) return setState({ status: 'noAccess', email: 'this account' });
      setState({ status: 'loading' });
      // Watched live, so removing someone in Settings locks them out at once.
      stopMember = onSnapshot(
        memberRef(email),
        (snap) => {
          if (snap.exists()) {
            const role = (snap.data().role ?? 'staff') as Member['role'];
            if (role === 'blocked') return setState({ status: 'noAccess', email });
            setState({ status: 'ready', member: { email, role }, name: user.displayName ?? email });
          } else if (!snap.metadata.fromCache) {
            // New here: join as staff. This listener then fires again with the new entry.
            joinAsStaff(email, user.displayName ?? '').catch(() => setState({ status: 'noAccess', email }));
          }
        },
        () => setState({ status: 'noAccess', email }),
      );
    });
    return () => {
      stopMember();
      stopAuth();
    };
  }, []);

  return <Context value={state}>{children}</Context>;
}

export async function signIn() {
  if (emulatorHost) {
    // The Auth emulator accepts unsigned tokens. Real Firebase projects reject them.
    const token = JSON.stringify({ sub: 'dev-owner', email: 'owner@example.com', email_verified: true, name: 'Dev Owner' });
    await signInWithCredential(auth, GoogleAuthProvider.credential(token));
    return true;
  }
  return googleSignIn();
}

export async function signOut() {
  await clearReminders();
  await googleSignOut();
  await firebaseSignOut(auth);
}
