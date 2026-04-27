const admin = require("firebase-admin");
const functions = require("firebase-functions");
const cors = require("cors")({ origin: true });

// Initialize Firebase Admin
admin.initializeApp();

const SOSHandler = require("./sos");
const AnomalyDetector = require("./anomaly");
const GeofenceHandler = require("./geofence");
const EFIRGenerator = require("./efir");

// Initialize handlers
const sosHandler = new SOSHandler();
const anomalyDetector = new AnomalyDetector();
const geofenceHandler = new GeofenceHandler();
const efirGenerator = new EFIRGenerator();

// ============================================================
// SOS FUNCTIONS
// ============================================================

/**
 * HTTP Callable: Trigger SOS Alert
 * Called from mobile app when panic button is pressed
 */
exports.triggerSOS = functions.https.onCall(async (data, context) => {
  // Verify authentication
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "User must be logged in");
  }

  const { location, message } = data;
  if (!location?.lat || !location?.lng) {
    throw new functions.https.HttpsError("invalid-argument", "Location (lat, lng) is required");
  }

  try {
    const result = await sosHandler.triggerSOS(context.auth.uid, location, message);
    return result;
  } catch (err) {
    console.error("SOS Error:", err);
    throw new functions.https.HttpsError("internal", err.message);
  }
});

/**
 * HTTP Callable: Resolve Alert
 */
exports.resolveAlert = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Must be logged in");
  }

  const { alertId } = data;
  if (!alertId) {
    throw new functions.https.HttpsError("invalid-argument", "alertId is required");
  }

  try {
    return await sosHandler.resolveAlert(alertId, context.auth.uid);
  } catch (err) {
    throw new functions.https.HttpsError("internal", err.message);
  }
});

// ============================================================
// ANOMALY DETECTION
// ============================================================

/**
 * Scheduled: Run anomaly detection every 5 minutes
 */
exports.runAnomalyDetection = functions.pubsub
  .schedule("every 5 minutes")
  .onRun(async () => {
    console.log("🔍 Running anomaly detection...");
    const results = await anomalyDetector.detectAll();
    console.log(`✅ Anomaly detection complete: ${results.checked} users checked, ${results.anomaliesDetected} anomalies found`);
    return results;
  });

/**
 * HTTP: Manual anomaly detection trigger (for testing)
 */
exports.checkAnomalies = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    try {
      const results = await anomalyDetector.detectAll();
      res.json(results);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
});

// ============================================================
// GEOFENCE
// ============================================================

/**
 * HTTP Callable: Check geofence for a location
 */
exports.checkGeofence = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Must be logged in");
  }

  const { lat, lng } = data;
  if (lat === undefined || lng === undefined) {
    throw new functions.https.HttpsError("invalid-argument", "lat and lng are required");
  }

  try {
    return await geofenceHandler.processEntry(context.auth.uid, lat, lng);
  } catch (err) {
    throw new functions.https.HttpsError("internal", err.message);
  }
});

/**
 * Firestore Trigger: When user location updates, check geofence
 */
exports.onLocationUpdate = functions.firestore
  .document("users/{userId}")
  .onUpdate(async (change, context) => {
    const before = change.before.data();
    const after = change.after.data();

    // Only run if location actually changed
    const beforeLoc = before.currentLocation;
    const afterLoc = after.currentLocation;

    if (!afterLoc) return null;

    const afterLat = afterLoc.latitude || afterLoc.lat;
    const afterLng = afterLoc.longitude || afterLoc.lng;

    if (!beforeLoc || beforeLoc.latitude !== afterLat || beforeLoc.longitude !== afterLng) {
      try {
        await geofenceHandler.processEntry(context.params.userId, afterLat, afterLng);
      } catch (err) {
        console.error("Geofence check failed:", err);
      }
    }

    return null;
  });

/**
 * HTTP: Seed risk zones
 */
exports.seedRiskZones = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    try {
      const result = await geofenceHandler.seedRiskZones();
      res.json({ success: true, ...result });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
});

// ============================================================
// e-FIR
// ============================================================

/**
 * HTTP: Generate e-FIR PDF
 */
exports.generateEFIR = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    const alertId = req.query.alertId || req.body?.alertId;
    if (!alertId) {
      return res.status(400).json({ error: "alertId is required" });
    }

    try {
      const pdfBuffer = await efirGenerator.generate(alertId);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename=eFIR-${alertId}.pdf`);
      res.send(pdfBuffer);
    } catch (err) {
      console.error("e-FIR Error:", err);
      res.status(500).json({ error: err.message });
    }
  });
});

// ============================================================
// USER MANAGEMENT
// ============================================================

/**
 * HTTP Callable: Update user location
 */
exports.updateLocation = functions.https.onCall(async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError("unauthenticated", "Must be logged in");
  }

  const { lat, lng } = data;
  const db = admin.firestore();
  const timestamp = admin.firestore.FieldValue.serverTimestamp();

  await db.collection("users").doc(context.auth.uid).update({
    currentLocation: new admin.firestore.GeoPoint(lat, lng),
    lastLocationUpdate: timestamp,
  });

  // Add to location history
  await db.collection("locationHistory").doc(context.auth.uid)
    .collection("history").add({
      lat,
      lng,
      timestamp,
      speed: data.speed || 0,
    });

  return { success: true };
});

/**
 * Auth Trigger: On new user creation, initialize Firestore profile
 */
exports.onNewUser = functions.auth.user().onCreate(async (user) => {
  const db = admin.firestore();
  await db.collection("users").doc(user.uid).set({
    name: user.displayName || "",
    email: user.email || "",
    photoURL: user.photoURL || "",
    touristId: `TH-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`,
    status: "safe",
    safetyScore: 100,
    isTracking: false,
    language: "en",
    emergencyContacts: [],
    tripItinerary: null,
    currentLocation: null,
    lastLocationUpdate: null,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  }, { merge: true });
});

/**
 * HTTP: Health check
 */
exports.health = functions.https.onRequest((req, res) => {
  cors(req, res, () => {
    res.json({
      status: "healthy",
      service: "TourHelp Backend",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
    });
  });
});
