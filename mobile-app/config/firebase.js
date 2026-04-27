import { initializeApp } from 'firebase/app';
import { initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';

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
  // For React Native, use AsyncStorage persistence
  try {
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(AsyncStorage),
    });
  } catch (e) {
    // Fallback if AsyncStorage not available
    const { getAuth } = require('firebase/auth');
    auth = getAuth(app);
  }
  db = getFirestore(app);
  functions = getFunctions(app);
} catch (e) {
  console.error('Firebase init error:', e.message);
}

export const IS_DEMO_MODE = false;
export { app, auth, db, functions };
