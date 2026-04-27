const admin = require("firebase-admin");

/**
 * Geofence Handler - Checks user location against predefined risk zones
 */
class GeofenceHandler {
  constructor() {
    this.db = admin.firestore();
  }

  /**
   * Check if a location falls within any risk zone
   * @param {number} lat - Latitude
   * @param {number} lng - Longitude
   * @returns {object} - { inRiskZone, zones[] }
   */
  async checkLocation(lat, lng) {
    const zonesSnapshot = await this.db.collection("riskZones").get();
    const matchedZones = [];

    for (const doc of zonesSnapshot.docs) {
      const zone = { id: doc.id, ...doc.data() };
      const centerLat = zone.center?.latitude || zone.center?.lat;
      const centerLng = zone.center?.longitude || zone.center?.lng;

      if (centerLat && centerLng && zone.radius) {
        const distance = this._haversineDistance(lat, lng, centerLat, centerLng);
        const radiusKm = zone.radius / 1000; // radius stored in meters

        if (distance <= radiusKm) {
          matchedZones.push({
            zoneId: doc.id,
            name: zone.name,
            type: zone.type,
            riskLevel: zone.riskLevel,
            description: zone.description,
            distance: Math.round(distance * 1000), // convert to meters
          });
        }
      }
    }

    return {
      inRiskZone: matchedZones.length > 0,
      zones: matchedZones.sort((a, b) => b.riskLevel - a.riskLevel),
      highestRisk: matchedZones.length > 0
        ? Math.max(...matchedZones.map((z) => z.riskLevel))
        : 0,
    };
  }

  /**
   * Process geofence entry - create alert if user enters risk zone
   */
  async processEntry(userId, lat, lng) {
    const result = await this.checkLocation(lat, lng);

    if (result.inRiskZone) {
      const userDoc = await this.db.collection("users").doc(userId).get();
      const userData = userDoc.exists ? userDoc.data() : { name: "Unknown" };

      for (const zone of result.zones) {
        // Check for existing active geofence alert for this zone
        const existing = await this.db.collection("alerts")
          .where("userId", "==", userId)
          .where("type", "==", "geofence")
          .where("status", "==", "active")
          .where("details", "==", `Entered risk zone: ${zone.name}`)
          .limit(1)
          .get();

        if (existing.empty) {
          await this.db.collection("alerts").add({
            userId,
            userName: userData.name || "Unknown",
            type: "geofence",
            location: new admin.firestore.GeoPoint(lat, lng),
            locationData: { lat, lng },
            timestamp: admin.firestore.FieldValue.serverTimestamp(),
            status: "active",
            details: `Entered risk zone: ${zone.name}`,
            riskLevel: zone.riskLevel,
            zoneId: zone.zoneId,
            notifiedContacts: [],
          });

          // Update safety score
          const newScore = Math.max(0, (userData.safetyScore || 100) - (zone.riskLevel * 5));
          await this.db.collection("users").doc(userId).update({
            safetyScore: newScore,
          });

          // Send FCM notification
          try {
            await admin.messaging().send({
              topic: "admin_alerts",
              notification: {
                title: "⚠️ Geofence Alert",
                body: `${userData.name} entered risk zone: ${zone.name}`,
              },
              data: { userId, zoneId: zone.zoneId, type: "geofence" },
            });
          } catch (e) {
            console.log("FCM skipped:", e.message);
          }
        }
      }
    }

    return result;
  }

  /**
   * Seed default risk zones (Indian tourist locations)
   */
  async seedRiskZones() {
    const defaultZones = [
      {
        name: "Old Delhi Chandni Chowk",
        type: "high_crowd",
        center: new admin.firestore.GeoPoint(28.6507, 77.2334),
        radius: 800,
        riskLevel: 6,
        description: "Extremely crowded area, risk of pickpocketing and getting lost",
      },
      {
        name: "Jaipur Pink City Night Zone",
        type: "high_crime",
        center: new admin.firestore.GeoPoint(26.9239, 75.8267),
        radius: 500,
        riskLevel: 7,
        description: "Higher crime rate reported after dark",
      },
      {
        name: "Goa Anjuna Beach Late Night",
        type: "high_crime",
        center: new admin.firestore.GeoPoint(15.5739, 73.7413),
        radius: 600,
        riskLevel: 5,
        description: "Tourist scams and theft reported frequently",
      },
      {
        name: "Mumbai Dharavi Area",
        type: "restricted",
        center: new admin.firestore.GeoPoint(19.0430, 72.8567),
        radius: 1000,
        riskLevel: 8,
        description: "Restricted area - not recommended for tourists",
      },
      {
        name: "Varanasi Ghats Night",
        type: "natural_hazard",
        center: new admin.firestore.GeoPoint(25.3176, 83.0068),
        radius: 400,
        riskLevel: 6,
        description: "Slippery ghats and river hazards at night",
      },
      {
        name: "Manali Rohtang Pass",
        type: "natural_hazard",
        center: new admin.firestore.GeoPoint(32.3716, 77.2480),
        radius: 2000,
        riskLevel: 9,
        description: "Extreme weather conditions, landslide risk",
      },
    ];

    const batch = this.db.batch();
    for (const zone of defaultZones) {
      const ref = this.db.collection("riskZones").doc();
      batch.set(ref, zone);
    }
    await batch.commit();

    return { seeded: defaultZones.length };
  }

  /**
   * Haversine distance formula (returns km)
   */
  _haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }
}

module.exports = GeofenceHandler;
