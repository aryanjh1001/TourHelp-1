import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db } from '../config/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isRegistered, setIsRegistered] = useState(false);

  useEffect(() => {
    loadUser();
  }, []);

  const loadUser = async () => {
    try {
      const savedUser = await AsyncStorage.getItem('tourhelp_user');
      if (savedUser) {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
        setIsRegistered(Boolean(parsed.name));
      }

      if (auth) {
        const { onAuthStateChanged } = require('firebase/auth');
        onAuthStateChanged(auth, async (firebaseUser) => {
          if (firebaseUser) {
            const userData = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName,
              photoURL: firebaseUser.photoURL,
            };
            // Try to get Firestore profile
            try {
              const { doc, getDoc } = require('firebase/firestore');
              const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
              if (userDoc.exists()) {
                Object.assign(userData, userDoc.data());
                setIsRegistered(true);
              }
            } catch (e) {}
            setUser(userData);
            await AsyncStorage.setItem('tourhelp_user', JSON.stringify(userData));
          } else {
            setUser(null);
            setIsRegistered(false);
            await AsyncStorage.removeItem('tourhelp_user');
          }
          setLoading(false);
        });
      } else {
        setLoading(false);
      }
    } catch (e) {
      setLoading(false);
    }
  };

  const loginWithGoogle = async () => {
    try {
      const { signInWithPopup, GoogleAuthProvider } = require('firebase/auth');
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      
      const uid = result.user.uid;
      const { doc, getDoc, setDoc } = require('firebase/firestore');
      const touristId = `TH-${new Date().getFullYear()}-${uid.substring(0,6).toUpperCase()}`;

      // SAFE: Read existing Firestore data FIRST so we don't lose contacts/trip plans
      let existingData = {};
      try {
        const userDoc = await getDoc(doc(db, 'users', uid));
        if (userDoc.exists()) {
          existingData = userDoc.data();
        }
      } catch (e) {
        console.warn('Could not fetch existing user data:', e);
      }

      // Merge local state with existing Firestore data (existing wins for user-edited fields)
      const userData = {
        uid,
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL,
        // Preserve all user-edited fields from Firestore
        ...existingData,
        // Always update these on login
        lastLogin: new Date().toISOString(),
        touristId: existingData.touristId || touristId,
        createdAt: existingData.createdAt || new Date().toISOString(),
      };

      // Write back only safe fields — merge: true ensures nothing is wiped
      await setDoc(doc(db, 'users', uid), {
        uid,
        email: userData.email,
        displayName: userData.displayName,
        photoURL: userData.photoURL,
        touristId: userData.touristId,
        createdAt: userData.createdAt,
        lastLogin: userData.lastLogin,
      }, { merge: true });

      await AsyncStorage.setItem('tourhelp_user', JSON.stringify(userData));
      setUser(userData);
      setIsRegistered(true);
      return userData;
    } catch (err) {
      console.error('Google login error:', err);
      throw err;
    }
  };

  const loginWithEmail = async (email, password) => {
    try {
      const { signInWithEmailAndPassword, createUserWithEmailAndPassword } = require('firebase/auth');
      let result;
      try {
        result = await signInWithEmailAndPassword(auth, email, password);
      } catch (e) {
        if (e.code === 'auth/user-not-found') {
          result = await createUserWithEmailAndPassword(auth, email, password);
        } else throw e;
      }
      
      let userData = {
        uid: result.user.uid,
        email: result.user.email,
        displayName: result.user.displayName || email.split('@')[0],
      };

      const { doc, getDoc, setDoc } = require('firebase/firestore');
      const touristId = `TH-${new Date().getFullYear()}-${userData.uid.substring(0,6).toUpperCase()}`;

      // 1. Fetch existing data first
      try {
        const userDoc = await getDoc(doc(db, 'users', userData.uid));
        if (userDoc.exists()) {
          Object.assign(userData, userDoc.data());
        }
      } catch (e) {
        console.warn('Could not fetch existing user data:', e);
      }

      // 2. Merge basic info back to Firestore
      await setDoc(doc(db, 'users', userData.uid), {
        uid: userData.uid,
        email: userData.email,
        displayName: userData.displayName,
        touristId: userData.touristId || touristId,
        createdAt: userData.createdAt || new Date().toISOString(),
      }, { merge: true });

      await AsyncStorage.setItem('tourhelp_user', JSON.stringify(userData));
      setUser(userData);
      setIsRegistered(true);
      return userData;
    } catch (err) {
      throw err;
    }
  };

  const updateProfile = async (profileData) => {
    const updatedUser = { ...user, ...profileData };
    await AsyncStorage.setItem('tourhelp_user', JSON.stringify(updatedUser));
    setUser(updatedUser);
    setIsRegistered(true);

    if (db && user?.uid) {
      try {
        const { doc, setDoc } = require('firebase/firestore');
        await setDoc(doc(db, 'users', user.uid), profileData, { merge: true });
      } catch (e) {
        console.error('Firestore update error:', e);
      }
    }

    return updatedUser;
  };

  const logout = async () => {
    await AsyncStorage.removeItem('tourhelp_user');
    setUser(null);
    setIsRegistered(false);
    if (auth) {
      try {
        const { signOut } = require('firebase/auth');
        await signOut(auth);
      } catch (e) {}
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isRegistered,
        IS_DEMO_MODE: false,
        loginWithGoogle,
        loginWithEmail,
        updateProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
