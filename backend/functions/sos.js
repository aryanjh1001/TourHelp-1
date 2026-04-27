const admin = require("firebase-admin");
const functions = require("firebase-functions");

/**
 * SOS Handler - Processes emergency alerts
 * Sends SMS via Twilio (if configured) and push notifications
 */
class SOSHandler {
  constructor() {
    this.db = admin.firestore();
    this.twilioClient = null;
    this.twilioFrom = null;
    this._initTwilio();
  }

  _initTwilio() {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID || functions.config().twilio?.account_sid;
      const token = process.env.TWILIO_AUTH_TOKEN || functions.config().twilio?.auth_token;
      const from = process.env.TWILIO_PHONE_NUMBER || functions.config().twilio?.phone_number;

      if (sid && token && from) {
        const twilio = require("twilio");
        this.twilioClient = twilio(sid, token);
        this.twilioFrom = from;
        console.log("✅ Twilio initialized successfully");
      } else {
        console.log("⚠️ Twilio not configured - SMS will be simulated");
      }
    } catch (err) {
      console.log("⚠️ Twilio init failed:", err.message);
    }
  }

  /**
   * Trigger SOS alert
   * @param {string} userId - User ID
   * @param {object} location - { lat, lng }
   * @param {string} message - Optional message
   */
  async triggerSOS(userId, location, message = "") {
    const timestamp = admin.firestore.FieldValue.serverTimestamp();

    // 1. Fetch user data
    const userDoc = await this.db.collection("users").doc(userId).get();
    if (!userDoc.exists) {
      throw new Error("User not found");
    }
    const userData = userDoc.data();

    // 2. Create alert document
    const alertRef = await this.db.collection("alerts").add({
      userId,
      userName: userData.name || "Unknown",
      type: "sos",
      location: new admin.firestore.GeoPoint(location.lat, location.lng),
      locationData: { lat: location.lat, lng: location.lng },
      timestamp,
      status: "active",
      details: message || `SOS triggered by ${userData.name}`,
      notifiedContacts: [],
      resolvedAt: null,
    });

    // 3. Update user status
    await this.db.collection("users").doc(userId).update({
      status: "emergency",
      lastKnownLocation: new admin.firestore.GeoPoint(location.lat, location.lng),
      lastLocationUpdate: timestamp,
    });

    // 4. Send SMS to emergency contacts
    const contacts = userData.emergencyContacts || [];
    const notified = [];
    const mapsLink = `https://maps.google.com/?q=${location.lat},${location.lng}`;

    for (const contact of contacts) {
      if (contact.phone) {
        const smsBody = `🚨 TOURHELP SOS ALERT!\n${userData.name} has triggered an emergency alert.\nLocation: ${mapsLink}\n${message ? `Message: ${message}` : ""}\nPlease respond immediately.`;

        const sent = await this._sendSMS(contact.phone, smsBody);
        if (sent) {
          notified.push(contact.phone);
        }
      }
    }

    // 5. Update alert with notified contacts
    await alertRef.update({ notifiedContacts: notified });

    // 6. Send FCM push notification to admin topic
    try {
      await admin.messaging().send({
        topic: "admin_alerts",
        notification: {
          title: "🚨 SOS Alert!",
          body: `${userData.name} triggered an emergency alert`,
        },
        data: {
          alertId: alertRef.id,
          userId,
          type: "sos",
          lat: String(location.lat),
          lng: String(location.lng),
        },
      });
    } catch (fcmErr) {
      console.log("FCM send skipped:", fcmErr.message);
    }

    // 7. Save to location history
    await this.db.collection("locationHistory").doc(userId)
      .collection("history").add({
        lat: location.lat,
        lng: location.lng,
        timestamp,
        event: "sos_triggered",
      });

    return {
      success: true,
      alertId: alertRef.id,
      notifiedCount: notified.length,
      smsSimulated: !this.twilioClient,
    };
  }

  /**
   * Send SMS via Twilio or simulate
   */
  async _sendSMS(to, body) {
    if (this.twilioClient) {
      try {
        await this.twilioClient.messages.create({
          body,
          from: this.twilioFrom,
          to,
        });
        console.log(`✅ SMS sent to ${to}`);
        return true;
      } catch (err) {
        console.error(`❌ SMS failed to ${to}:`, err.message);
        return false;
      }
    } else {
      console.log(`📱 [SIMULATED SMS] To: ${to}\n${body}`);
      return true; // Count as notified in demo mode
    }
  }

  /**
   * Resolve an existing alert
   */
  async resolveAlert(alertId, resolvedBy) {
    await this.db.collection("alerts").doc(alertId).update({
      status: "resolved",
      resolvedAt: admin.firestore.FieldValue.serverTimestamp(),
      resolvedBy,
    });

    // Get the alert to update the user status
    const alertDoc = await this.db.collection("alerts").doc(alertId).get();
    if (alertDoc.exists) {
      const alertData = alertDoc.data();
      // Check if user has any other active alerts
      const activeAlerts = await this.db.collection("alerts")
        .where("userId", "==", alertData.userId)
        .where("status", "==", "active")
        .get();

      if (activeAlerts.empty) {
        await this.db.collection("users").doc(alertData.userId).update({
          status: "safe",
        });
      }
    }

    return { success: true };
  }
}

module.exports = SOSHandler;
