import type { Repo } from './repo'
import { LocalRepo } from './localRepo'
import { FirebaseRepo } from './firebaseRepo'

const env = import.meta.env
const cfg = {
  apiKey: env.VITE_FIREBASE_API_KEY as string,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN as string,
  projectId: env.VITE_FIREBASE_PROJECT_ID as string,
  appId: env.VITE_FIREBASE_APP_ID as string,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
}

/** Firebase when configured; otherwise everything runs locally on this device. */
export const repo: Repo = cfg.apiKey && cfg.projectId ? new FirebaseRepo(cfg) : new LocalRepo()
export const isLocal = repo.mode === 'local'
