/**
 * Firestore Data Service
 * Handles all real-time Firestore operations for live mode
 */
import {
  collection,
  doc,
  getDocs,
  getDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  updateDoc,
  addDoc,
  serverTimestamp,
  limit,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../config/firebase';

class FirestoreService {
  // ========================
  // TOURISTS
  // ========================
  getTourists(callback) {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'desc'));
    return onSnapshot(q, (snapshot) => {
      const tourists = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        currentLocation: doc.data().currentLocation
          ? { lat: doc.data().currentLocation.latitude || doc.data().currentLocation.lat, lng: doc.data().currentLocation.longitude || doc.data().currentLocation.lng }
          : null,
        lastLocationUpdate: doc.data().lastLocationUpdate?.toDate?.()
          ? doc.data().lastLocationUpdate.toDate().toISOString()
          : doc.data().lastLocationUpdate || null,
      }));
      callback(tourists);
    }, (error) => {
      console.error('Error fetching tourists:', error);
      callback([]);
    });
  }

  async getTourist(id) {
    const docRef = doc(db, 'users', id);
    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) return null;
    const data = docSnap.data();
    return {
      id: docSnap.id,
      ...data,
      currentLocation: data.currentLocation
        ? { lat: data.currentLocation.latitude || data.currentLocation.lat, lng: data.currentLocation.longitude || data.currentLocation.lng }
        : null,
      lastLocationUpdate: data.lastLocationUpdate?.toDate?.()
        ? data.lastLocationUpdate.toDate().toISOString()
        : data.lastLocationUpdate || null,
    };
  }

  // ========================
  // ALERTS
  // ========================
  getAlerts(callback, statusFilter = null) {
    let q;
    if (statusFilter) {
      q = query(
        collection(db, 'alerts'),
        where('status', '==', statusFilter),
        limit(100)
      );
    } else {
      q = query(
        collection(db, 'alerts'),
        limit(100)
      );
    }

    return onSnapshot(q, (snapshot) => {
      const alerts = snapshot.docs.map(doc => {
        const data = doc.data();
        // Normalize timestamp from various formats
        let ts = data.timestamp?.toDate?.()
          ? data.timestamp.toDate().toISOString()
          : data.timestamp || data.createdAt || null;
        return {
          id: doc.id,
          ...data,
          locationData: data.locationData || (data.location
            ? { lat: data.location.latitude || data.location.lat, lng: data.location.longitude || data.location.lng }
            : null),
          timestamp: ts,
        };
      });
      // Sort client-side (newest first) so we don't miss docs without a timestamp field
      alerts.sort((a, b) => {
        const ta = a.timestamp ? new Date(a.timestamp).getTime() : 0;
        const tb = b.timestamp ? new Date(b.timestamp).getTime() : 0;
        return tb - ta;
      });
      callback(alerts);
    }, (error) => {
      console.error('Error fetching alerts:', error);
      callback([]);
    });
  }

  /**
   * Admin confirms an alert. If tourist already confirmed, alert resolves fully.
   */
  async adminConfirmAlert(alertId) {
    const alertRef = doc(db, 'alerts', alertId);
    const alertSnap = await getDoc(alertRef);
    if (!alertSnap.exists()) throw new Error('Alert not found');

    const data = alertSnap.data();
    const touristAlreadyConfirmed = data.touristConfirmed === true;

    await updateDoc(alertRef, {
      adminConfirmed: true,
      adminConfirmedAt: serverTimestamp(),
      status: touristAlreadyConfirmed ? 'resolved' : 'admin_confirmed',
      ...(touristAlreadyConfirmed ? { resolvedAt: serverTimestamp() } : {}),
    });

    return {
      success: true,
      fullyResolved: touristAlreadyConfirmed,
      newStatus: touristAlreadyConfirmed ? 'resolved' : 'admin_confirmed',
    };
  }

  /**
   * Tourist confirms they are safe. If admin already confirmed, alert resolves fully.
   */
  async touristConfirmAlert(alertId) {
    const alertRef = doc(db, 'alerts', alertId);
    const alertSnap = await getDoc(alertRef);
    if (!alertSnap.exists()) throw new Error('Alert not found');

    const data = alertSnap.data();
    const adminAlreadyConfirmed = data.adminConfirmed === true;

    await updateDoc(alertRef, {
      touristConfirmed: true,
      touristConfirmedAt: serverTimestamp(),
      status: adminAlreadyConfirmed ? 'resolved' : 'tourist_confirmed',
      ...(adminAlreadyConfirmed ? { resolvedAt: serverTimestamp() } : {}),
    });

    return {
      success: true,
      fullyResolved: adminAlreadyConfirmed,
      newStatus: adminAlreadyConfirmed ? 'resolved' : 'tourist_confirmed',
    };
  }

  // Legacy fallback (kept for backward compatibility)
  async resolveAlert(alertId) {
    return this.adminConfirmAlert(alertId);
  }

  // ========================
  // SOS
  // ========================
  async triggerSOS(userId, location, message) {
    try {
      const triggerSOSFn = httpsCallable(functions, 'triggerSOS');
      const result = await triggerSOSFn({ location, message });
      return result.data;
    } catch (err) {
      // Fallback: direct Firestore write
      const alertRef = await addDoc(collection(db, 'alerts'), {
        userId,
        type: 'sos',
        location: { lat: location.lat, lng: location.lng },
        locationData: location,
        timestamp: serverTimestamp(),
        status: 'active',
        details: message || 'SOS Alert',
        notifiedContacts: [],
      });
      return { success: true, alertId: alertRef.id, smsSimulated: true };
    }
  }

  // ========================
  // RISK ZONES
  // ========================
  getRiskZones(callback) {
    return onSnapshot(collection(db, 'riskZones'), (snapshot) => {
      const zones = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        center: doc.data().center
          ? { lat: doc.data().center.latitude, lng: doc.data().center.longitude }
          : null,
      }));
      callback(zones);
    }, (error) => {
      console.error('Error fetching risk zones:', error);
      callback([]);
    });
  }

  // ========================
  // LOCATION HISTORY
  // ========================
  getLocationHistory(userId, callback) {
    const q = query(
      collection(db, 'locationHistory', userId, 'history'),
      orderBy('timestamp', 'desc'),
      limit(100)
    );
    return onSnapshot(q, (snapshot) => {
      const history = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data(),
        timestamp: doc.data().timestamp?.toDate?.()
          ? doc.data().timestamp.toDate().toISOString()
          : doc.data().timestamp,
      }));
      callback(history);
    });
  }
}

export const firestoreService = new FirestoreService();
export default firestoreService;
