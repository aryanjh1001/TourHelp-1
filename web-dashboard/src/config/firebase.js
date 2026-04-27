import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: "AIzaSyBWZrsVCLcdNEjOo3fQqBhAcmNCuJke-KE",
  authDomain: "tour-help-65956.firebaseapp.com",
  projectId: "tour-help-65956",
  storageBucket: "tour-help-65956.firebasestorage.app",
  messagingSenderId: "148997911989",
  appId: "1:148997911989:web:596d2672cda49071d895fc",
  measurementId: "G-3JWKVHGJGW"
};

let app, auth, db, functions;

try {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
  functions = getFunctions(app);
  console.log('🟢 Firebase initialized (Live Mode)');
} catch (e) {
  console.error('Firebase init failed:', e.message);
}

export const IS_DEMO_MODE = false;
export const GOOGLE_MAPS_API_KEY = import.meta.env?.VITE_GOOGLE_MAPS_API_KEY || 'AIzaSyDzDVAOSxLDLDS7VJJxMXZTd_ezI0tQgQU';
export const HAS_MAPS = Boolean(GOOGLE_MAPS_API_KEY);

export { app, auth, db, functions };
