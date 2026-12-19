'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

import { fetchWithTokenRefresh } from './auth-fetch';
export { fetchWithTokenRefresh };

export async function authFetch(
  input: string,
  init: RequestInit = {},
  userOverride?: User | null
): Promise<Response> {
  await auth.authStateReady();
  const user = userOverride ?? auth.currentUser;
  if (!user) {
    throw new Error('User must be signed in.');
  }
  return fetchWithTokenRefresh({
    input,
    init,
    getToken: (forceRefresh) => user.getIdToken(forceRefresh),
  });
}
