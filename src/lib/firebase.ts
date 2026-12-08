import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  onAuthStateChanged,
  signInAnonymously,
  type Auth,
  type User,
} from "firebase/auth";
import { getDatabase, type Database } from "firebase/database";

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Database | null = null;
let signInInFlight: Promise<User | null> | null = null;

function readConfig() {
  const env = import.meta.env as Record<string, string | undefined>;
  const apiKey = env["VITE_FIREBASE_API_KEY"];
  const authDomain = env["VITE_FIREBASE_AUTH_DOMAIN"];
  const databaseURL = env["VITE_FIREBASE_DATABASE_URL"];
  const projectId = env["VITE_FIREBASE_PROJECT_ID"];
  const storageBucket = env["VITE_FIREBASE_STORAGE_BUCKET"];
  const messagingSenderId = env["VITE_FIREBASE_MESSAGING_SENDER_ID"];
  const appId = env["VITE_FIREBASE_APP_ID"];
  const measurementId = env["VITE_FIREBASE_MEASUREMENT_ID"];

  if (!apiKey || !databaseURL || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    databaseURL,
    projectId,
    appId,
    ...(authDomain ? { authDomain } : {}),
    ...(storageBucket ? { storageBucket } : {}),
    ...(messagingSenderId ? { messagingSenderId } : {}),
    ...(measurementId ? { measurementId } : {}),
  };
}

export function isFirebaseConfigured(): boolean {
  return readConfig() !== null;
}

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined") return null;
  if (cachedApp) return cachedApp;

  const config = readConfig();
  if (!config) return null;

  cachedApp = getApps().length > 0 ? getApp() : initializeApp(config);
  return cachedApp;
}

export function getFirebaseAuth(): Auth | null {
  if (typeof window === "undefined") return null;
  if (cachedAuth) return cachedAuth;

  const app = getFirebaseApp();
  if (!app) return null;

  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function getFirebaseDb(): Database | null {
  if (typeof window === "undefined") return null;
  if (cachedDb) return cachedDb;

  const app = getFirebaseApp();
  if (!app) return null;

  cachedDb = getDatabase(app);
  return cachedDb;
}

/**
 * Ensures the visitor has an active Firebase Anonymous Auth session,
 * preserving their persisted UID across page refreshes.
 */
export async function ensureSignedIn(): Promise<User | null> {
  if (typeof window === "undefined") return null;
  const auth = getFirebaseAuth();
  if (!auth) return null;

  if (auth.currentUser) {
    return auth.currentUser;
  }

  if (signInInFlight) {
    return signInInFlight;
  }

  signInInFlight = (async () => {
    const existing = await new Promise<User | null>((resolve) => {
      const unsubscribe = onAuthStateChanged(
        auth,
        (user) => {
          unsubscribe();
          resolve(user);
        },
        () => {
          unsubscribe();
          resolve(null);
        },
      );
    });

    if (existing) {
      return existing;
    }

    const cred = await signInAnonymously(auth);
    return cred.user;
  })();

  try {
    return await signInInFlight;
  } finally {
    signInInFlight = null;
  }
}
