const admin = require("firebase-admin");
const PDFDocument = require("pdfkit");

/**
 * e-FIR (Electronic First Information Report) Generator
 * Creates PDF documents for incident reports
 */
class EFIRGenerator {
  constructor() {
    this.db = admin.firestore();
  }

  /**
   * Generate e-FIR PDF for an alert
   * @param {string} alertId - Alert document ID
   * @returns {Buffer} PDF buffer
   */
  async generate(alertId) {
    // Fetch alert data
    const alertDoc = await this.db.collection("alerts").doc(alertId).get();
    if (!alertDoc.exists) {
      throw new Error("Alert not found");
    }
    const alert = alertDoc.data();

    // Fetch user data
    const userDoc = await this.db.collection("users").doc(alert.userId).get();
    const user = userDoc.exists ? userDoc.data() : {};

    // Generate PDF
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: "A4",
        margin: 50,
        info: {
          Title: `e-FIR Report - ${alertId}`,
          Author: "TourHelp Safety System",
          Subject: "Electronic First Information Report",
        },
      });

      const chunks = [];
      doc.on("data", (chunk) => chunks.push(chunk));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      // Header
      doc.fontSize(24).font("Helvetica-Bold")
        .text("TourHelp", { align: "center" });
      doc.fontSize(10).font("Helvetica")
        .text("Smart Tourist Safety Monitoring System", { align: "center" });
      doc.moveDown(0.5);

      // Title
      doc.fontSize(18).font("Helvetica-Bold")
        .fillColor("#CC0000")
        .text("ELECTRONIC FIRST INFORMATION REPORT (e-FIR)", { align: "center" });
      doc.fillColor("#000000");
      doc.moveDown(1);

      // Divider
      doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
      doc.moveDown(1);

      // Report Info
      const reportDate = new Date().toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        dateStyle: "full",
        timeStyle: "medium",
      });

      doc.fontSize(11).font("Helvetica-Bold").text("REPORT DETAILS", { underline: true });
      doc.moveDown(0.5);
      doc.font("Helvetica").fontSize(10);
      this._addField(doc, "Report ID", alertId.toUpperCase());
      this._addField(doc, "Report Date", reportDate);
      this._addField(doc, "Alert Type", (alert.type || "unknown").toUpperCase().replace("_", " "));
      this._addField(doc, "Status", (alert.status || "active").toUpperCase());
      this._addField(doc, "Risk Level", alert.riskLevel ? `${alert.riskLevel}/10` : "N/A");
      doc.moveDown(1);

      // Tourist Information
      doc.fontSize(11).font("Helvetica-Bold").text("TOURIST INFORMATION", { underline: true });
      doc.moveDown(0.5);
      doc.font("Helvetica").fontSize(10);
      this._addField(doc, "Name", user.name || "N/A");
      this._addField(doc, "Email", user.email || "N/A");
      this._addField(doc, "Tourist ID", user.touristId || "N/A");
      this._addField(doc, "Document Type", user.aadhaar ? "Aadhaar" : user.passport ? "Passport" : "N/A");
      this._addField(doc, "Language", user.language || "en");
      if (user.tripItinerary) {
        this._addField(doc, "Trip Start", user.tripItinerary.startDate || "N/A");
        this._addField(doc, "Trip End", user.tripItinerary.endDate || "N/A");
      }
      doc.moveDown(1);

      // Emergency Contacts
      doc.fontSize(11).font("Helvetica-Bold").text("EMERGENCY CONTACTS", { underline: true });
      doc.moveDown(0.5);
      doc.font("Helvetica").fontSize(10);
      if (user.emergencyContacts?.length > 0) {
        user.emergencyContacts.forEach((contact, i) => {
          this._addField(doc, `Contact ${i + 1}`, `${contact.name} (${contact.relation}) - ${contact.phone}`);
        });
      } else {
        doc.text("No emergency contacts on file");
      }
      doc.moveDown(1);

      // Incident Details
      doc.fontSize(11).font("Helvetica-Bold").text("INCIDENT DETAILS", { underline: true });
      doc.moveDown(0.5);
      doc.font("Helvetica").fontSize(10);
      this._addField(doc, "Description", alert.details || "No details provided");

      const alertTime = alert.timestamp?.toDate
        ? alert.timestamp.toDate().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })
        : "Unknown";
      this._addField(doc, "Time of Incident", alertTime);

      if (alert.locationData) {
        this._addField(doc, "Latitude", String(alert.locationData.lat));
        this._addField(doc, "Longitude", String(alert.locationData.lng));
        this._addField(doc, "Google Maps",
          `https://maps.google.com/?q=${alert.locationData.lat},${alert.locationData.lng}`);
      }

      if (alert.notifiedContacts?.length > 0) {
        this._addField(doc, "Contacts Notified", alert.notifiedContacts.join(", "));
      }
      doc.moveDown(1.5);

      // Divider
      doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
      doc.moveDown(1);

      // Footer
      doc.fontSize(8).font("Helvetica")
        .fillColor("#666666")
        .text("This is an electronically generated report by TourHelp Safety System.", { align: "center" })
        .text("This document serves as a preliminary incident report and may be used for official filing.", { align: "center" })
        .text(`Generated on ${reportDate}`, { align: "center" });

      doc.end();
    });
  }

  _addField(doc, label, value) {
    doc.font("Helvetica-Bold").text(`${label}: `, { continued: true });
    doc.font("Helvetica").text(value || "N/A");
  }
}

module.exports = EFIRGenerator;
