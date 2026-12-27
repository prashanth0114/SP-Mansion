import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

import { auth } from './firebase';

export async function googleSignIn(): Promise<boolean> {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    return true;
  } catch (e) {
    if (e instanceof Error && e.message.includes('popup-closed-by-user')) return false;
    throw e;
  }
}

export async function googleSignOut() {}
