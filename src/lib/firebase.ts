'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, type User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export async function syncServerSessionCookie(user: User): Promise<boolean> {
  const token = await user.getIdToken();
  const res = await fetch('/api/v1/auth/session', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'X-Requested-With': 'XMLHttpRequest',
    },
    credentials: 'include',
  });
  return res.ok;
}

export async function clearServerSessionCookie(): Promise<void> {
  await fetch('/api/v1/auth/session', {
    method: 'DELETE',
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
    },
    credentials: 'include',
  }).catch(() => undefined);
}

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
