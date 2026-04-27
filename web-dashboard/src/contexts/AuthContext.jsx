import { createContext, useContext, useState, useEffect } from 'react';
import { auth, db } from '../config/firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [role, setRole] = useState(localStorage.getItem('tourhelp_role') || 'admin');

  const updateRole = (newRole) => {
    setRole(newRole);
    localStorage.setItem('tourhelp_role', newRole);
  };

  useEffect(() => {
    // Live Firebase auth listener
    let unsubscribe = () => {};
    (async () => {
      try {
        const { onAuthStateChanged } = await import('firebase/auth');
        const { doc, getDoc } = await import('firebase/firestore');
        unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
          if (firebaseUser) {
            try {
              const userDoc = await getDoc(doc(db, 'admins', firebaseUser.uid));
              setUser({
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                displayName: firebaseUser.displayName,
                photoURL: firebaseUser.photoURL,
                isAdmin: userDoc.exists() ? userDoc.data().role === 'admin' : true,
              });
            } catch {
              setUser({
                uid: firebaseUser.uid,
                email: firebaseUser.email,
                displayName: firebaseUser.displayName,
                photoURL: firebaseUser.photoURL,
                isAdmin: true,
              });
            }
          } else {
            setUser(null);
          }
          setLoading(false);
        });
      } catch (e) {
        console.warn('Firebase auth init failed, falling back to demo:', e);
        setLoading(false);
      }
    })();

    return () => unsubscribe();
  }, []);

  const loginWithGoogle = async () => {
    setError(null);

    try {
      const { signInWithPopup, GoogleAuthProvider } = await import('firebase/auth');
      const { doc, setDoc, getDoc } = await import('firebase/firestore');
      const provider = new GoogleAuthProvider();
      const result = await signInWithPopup(auth, provider);
      
      const uid = result.user.uid;
      const touristId = `TH-${new Date().getFullYear()}-${uid.substring(0,6).toUpperCase()}`;

      // SAFE: Read existing data FIRST — never overwrite what the user has saved
      const existingSnap = await getDoc(doc(db, 'users', uid));
      const existingData = existingSnap.exists() ? existingSnap.data() : {};

      // Only write fields that are safe to always update on login
      // All other fields (emergencyContacts, tripItinerary, phone, etc.) are preserved via merge
      await setDoc(doc(db, 'users', uid), {
        uid,
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL || null,
        // Only set role & touristId if they don't already exist
        role: existingData.role || (role === 'admin' ? 'tourist' : role) || 'tourist',
        touristId: existingData.touristId || touristId,
        // Only set createdAt if it doesn't exist — never overwrite
        createdAt: existingData.createdAt || new Date().toISOString(),
        lastLogin: new Date().toISOString(),
      }, { merge: true });

      setUser({
        uid,
        email: result.user.email,
        displayName: result.user.displayName,
        photoURL: result.user.photoURL,
        role: existingData.role || 'tourist',
      });

      return result.user;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const loginWithEmail = async (email, password) => {
    setError(null);

    try {
      const { signInWithEmailAndPassword, createUserWithEmailAndPassword } = await import('firebase/auth');
      const { doc, setDoc } = await import('firebase/firestore');
      let result;
      try {
        result = await signInWithEmailAndPassword(auth, email, password);
      } catch (signInError) {
        if (signInError.code === 'auth/user-not-found') {
          result = await createUserWithEmailAndPassword(auth, email, password);
          if (role === 'admin' || role === 'police') {
            await setDoc(doc(db, 'admins', result.user.uid), {
              email: result.user.email, role: role, createdAt: new Date().toISOString(),
            });
          } else {
            await setDoc(doc(db, 'users', result.user.uid), {
              uid: result.user.uid,
              email: result.user.email,
              role: 'tourist',
              createdAt: new Date().toISOString(),
            });
          }
        } else throw signInError;
      }
      return result.user;
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const registerTourist = async (touristData) => {
    setError(null);
    try {
      const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
      const { doc, setDoc } = await import('firebase/firestore');
      const result = await createUserWithEmailAndPassword(auth, touristData.email, touristData.password);
      
      await updateProfile(result.user, { displayName: touristData.firstName + ' ' + touristData.lastName });
      
      const touristId = `TH-${new Date().getFullYear()}-${result.user.uid.substring(0,6).toUpperCase()}`;

      await setDoc(doc(db, 'users', result.user.uid), {
        uid: result.user.uid,
        email: touristData.email,
        name: touristData.firstName + ' ' + touristData.lastName,
        phone: touristData.phone,
        nationality: touristData.nationality || '',
        idNumber: touristData.idNumber || '',
        touristId,
        role: 'tourist',
        safetyScore: 90,
        emergencyContacts: [{
          name: touristData.contactName,
          phone: touristData.contactPhone,
          relation: touristData.contactRelation || 'Other'
        }],
        createdAt: new Date().toISOString(),
      });
      
      return { user: result.user, touristId, name: touristData.firstName + ' ' + touristData.lastName };
    } catch (err) {
      setError(err.message);
      throw err;
    }
  };

  const logout = async () => {

    try {
      const { signOut } = await import('firebase/auth');
      await signOut(auth);
    } catch {}
    setUser(null);
    setRole('admin');
    localStorage.removeItem('tourhelp_role');
  };

  return (
    <AuthContext.Provider value={{ user, loading, error, role, setRole: updateRole, loginWithGoogle, loginWithEmail, registerTourist, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
