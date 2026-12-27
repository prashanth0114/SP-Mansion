import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
// @ts-ignore The React Native entry exports this; some published typings leave it out.
import { connectAuthEmulator, getAuth, getReactNativePersistence, initializeAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { connectStorageEmulator, getStorage } from 'firebase/storage';
import { Platform } from 'react-native';

// Expo inlines EXPO_PUBLIC_ values only when each is written out in full.
const config = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isConfigured = Boolean(config.apiKey && config.projectId && config.appId);

/** Set to a host such as 127.0.0.1 to use the Firebase emulators. Ignored in release builds. */
export const emulatorHost = __DEV__ ? process.env.EXPO_PUBLIC_EMULATOR_HOST : undefined;

const fresh = getApps().length === 0;
// Without a config the app still starts, so it can show what is missing.
const app = fresh
  ? initializeApp(isConfigured ? config : { apiKey: 'missing', projectId: 'missing', appId: 'missing' })
  : getApp();

export const auth: Auth =
  Platform.OS === 'web' || !fresh
    ? getAuth(app)
    : initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
export const db = getFirestore(app);
export const storage = getStorage(app, isConfigured ? undefined : 'gs://missing');

if (emulatorHost && fresh) {
  connectAuthEmulator(auth, `http://${emulatorHost}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, emulatorHost, 8080);
  connectStorageEmulator(storage, emulatorHost, 9199);
}
