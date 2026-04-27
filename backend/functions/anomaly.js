const admin = require("firebase-admin");

/**
 * AI Anomaly Detection Engine
 * Detects: inactivity, route deviation, location signal loss
 */
class AnomalyDetector {
  constructor() {
    this.db = admin.firestore();
    this.INACTIVITY_THRESHOLD_MS = 30 * 60 * 1000; // 30 minutes
    this.DEVIATION_THRESHOLD_KM = 2; // 2 km from expected route
    this.SIGNAL_LOSS_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes no signal
  }

  /**
   * Run anomaly detection across all active tourists
   */
  async detectAll() {
    const usersSnapshot = await this.db.collection("users")
      .where("isTracking", "==", true)
      .get();

    const results = {
      checked: 0,
      anomaliesDetected: 0,
      details: [],
    };

    for (const userDoc of usersSnapshot.docs) {
      const userData = userDoc.data();
      const userId = userDoc.id;
      results.checked++;

      try {
        // Check inactivity
        const inactivity = await this._checkInactivity(userId, userData);
        if (inactivity) {
          results.anomaliesDetected++;
          results.details.push(inactivity);
        }

        // Check route deviation
        const deviation = await this._checkRouteDeviation(userId, userData);
        if (deviation) {
          results.anomaliesDetected++;
          results.details.push(deviation);
        }

        // Check signal loss
        const signalLoss = this._checkSignalLoss(userId, userData);
        if (signalLoss) {
          results.anomaliesDetected++;
          results.details.push(signalLoss);
        }
      } catch (err) {
        console.error(`Error checking user ${userId}:`, err.message);
      }
    }

    return results;
  }

  /**
   * Check if user has been inactive (no movement) for too long
   */
  async _checkInactivity(userId, userData) {
    const historyRef = this.db
      .collection("locationHistory")
      .doc(userId)
      .collection("history")
      .orderBy("timestamp", "desc")
      .limit(10);

    const historySnap = await historyRef.get();
    if (historySnap.empty || historySnap.size < 2) return null;

    const locations = historySnap.docs.map((d) => d.data());
    const latest = locations[0];
    const oldest = locations[locations.length - 1];

    // Check if all recent locations are within 50m of each other
    const allClose = locations.every((loc) => {
      const dist = this._haversineDistance(
        latest.lat, latest.lng,
        loc.lat, loc.lng
      );
      return dist < 0.05; // 50 meters
    });

    if (allClose && latest.timestamp && oldest.timestamp) {
      const latestTime = latest.timestamp.toDate ? latest.timestamp.toDate() : new Date(latest.timestamp);
      const oldestTime = oldest.timestamp.toDate ? oldest.timestamp.toDate() : new Date(oldest.timestamp);
      const duration = latestTime.getTime() - oldestTime.getTime();

      if (duration > this.INACTIVITY_THRESHOLD_MS) {
        return this._createAlert(userId, userData, "inactivity",
          `No movement detected for ${Math.round(duration / 60000)} minutes`,
          { lat: latest.lat, lng: latest.lng }
        );
      }
    }

    return null;
  }

  /**
   * Check if user has deviated from expected route
   */
  async _checkRouteDeviation(userId, userData) {
    if (!userData.tripItinerary?.destinations?.length) return null;
    if (!userData.currentLocation) return null;

    const currentLat = userData.currentLocation.latitude || userData.currentLocation.lat;
    const currentLng = userData.currentLocation.longitude || userData.currentLocation.lng;

    // Check distance from nearest expected destination
    let minDist = Infinity;
    for (const dest of userData.tripItinerary.destinations) {
      if (dest.lat && dest.lng) {
        const dist = this._haversineDistance(currentLat, currentLng, dest.lat, dest.lng);
        minDist = Math.min(minDist, dist);
      }
    }

    if (minDist > this.DEVIATION_THRESHOLD_KM && minDist !== Infinity) {
      return this._createAlert(userId, userData, "route_deviation",
        `User is ${minDist.toFixed(1)}km away from any planned destination`,
        { lat: currentLat, lng: currentLng }
      );
    }

    return null;
  }

  /**
   * Check if user's location signal has been lost
   */
  _checkSignalLoss(userId, userData) {
    if (!userData.lastLocationUpdate) return null;

    const lastUpdate = userData.lastLocationUpdate.toDate
      ? userData.lastLocationUpdate.toDate()
      : new Date(userData.lastLocationUpdate);
    const now = new Date();
    const gap = now.getTime() - lastUpdate.getTime();

    if (gap > this.SIGNAL_LOSS_THRESHOLD_MS && userData.isTracking) {
      return this._createAlertSync(userId, userData, "signal_loss",
        `No location signal for ${Math.round(gap / 60000)} minutes`
      );
    }

    return null;
  }

  /**
   * Create an anomaly alert in Firestore
   */
  async _createAlert(userId, userData, type, details, location) {
    const alertData = {
      userId,
      userName: userData.name || "Unknown",
      type: `anomaly_${type}`,
      details,
      location: location
        ? new admin.firestore.GeoPoint(location.lat, location.lng)
        : null,
      locationData: location || null,
      timestamp: admin.firestore.FieldValue.serverTimestamp(),
      status: "active",
      notifiedContacts: [],
    };

    // Check for duplicate active alerts (same user, same type)
    const existing = await this.db.collection("alerts")
      .where("userId", "==", userId)
      .where("type", "==", `anomaly_${type}`)
      .where("status", "==", "active")
      .limit(1)
      .get();

    if (!existing.empty) {
      // Update existing instead of creating duplicate
      await existing.docs[0].ref.update({
        details,
        timestamp: admin.firestore.FieldValue.serverTimestamp(),
      });
      return { ...alertData, alertId: existing.docs[0].id, updated: true };
    }

    const ref = await this.db.collection("alerts").add(alertData);

    // Mark user as at risk
    await this.db.collection("users").doc(userId).update({
      status: "at_risk",
    });

    // Send FCM notification
    try {
      await admin.messaging().send({
        topic: "admin_alerts",
        notification: {
          title: `⚠️ Anomaly: ${type.replace("_", " ").toUpperCase()}`,
          body: `${userData.name}: ${details}`,
        },
        data: {
          alertId: ref.id,
          userId,
          type: `anomaly_${type}`,
        },
      });
    } catch (e) {
      console.log("FCM skipped:", e.message);
    }

    return { ...alertData, alertId: ref.id };
  }

  _createAlertSync(userId, userData, type, details) {
    // For synchronous checks, schedule the async alert creation
    this._createAlert(userId, userData, type, details, null).catch(console.error);
    return { userId, type, details, pending: true };
  }

  /**
   * Haversine distance formula (returns km)
   */
  _haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = this._toRad(lat2 - lat1);
    const dLon = this._toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this._toRad(lat1)) * Math.cos(this._toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  _toRad(deg) {
    return deg * (Math.PI / 180);
  }
}

module.exports = AnomalyDetector;
