import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { GoogleAuthProvider, signInWithCredential } from 'firebase/auth';

import { auth } from './firebase';

GoogleSignin.configure({
  webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
  iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined,
});

/** Resolves false when the person closes the Google sheet. */
export async function googleSignIn(): Promise<boolean> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await GoogleSignin.signIn();
  if (result.type !== 'success') return false;
  if (!result.data.idToken) throw new Error('Google did not return a sign-in token. Check the Web client ID in .env.');
  await signInWithCredential(auth, GoogleAuthProvider.credential(result.data.idToken));
  return true;
}

/** Forgets the Google account too, so the next sign-in asks which one to use. */
export const googleSignOut = () => GoogleSignin.signOut().then(() => undefined, () => undefined);
