import { useState, useMemo } from 'react';
import firestoreService from '../services/firestoreService';
import { jsPDF } from 'jspdf';

export default function EFIRGenerator({ alertId, onClose }) {
  const [generating, setGenerating] = useState(false);

  const [data, setData] = useState(null);

  useEffect(() => {
    async function load() {
      const { doc, getDoc } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      const alertSnap = await getDoc(doc(db, 'alerts', alertId));
      if (alertSnap.exists()) {
        const alertData = alertSnap.data();
        const touristSnap = await getDoc(doc(db, 'users', alertData.userId));
        setData({
          alert: { id: alertSnap.id, ...alertData },
          tourist: touristSnap.exists() ? { id: touristSnap.id, ...touristSnap.data() } : null
        });
      }
    }
    load();
  }, [alertId]);

  const generatePDF = async () => {
    setGenerating(true);

    try {
      // In live mode, try calling the Cloud Function
      const functionsUrl = import.meta.env.VITE_FUNCTIONS_URL || '';
      if (functionsUrl) {
        try {
          const response = await fetch(`${functionsUrl}/generateEFIR?alertId=${alertId}`);
          if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `eFIR-${alertId}.pdf`;
            link.click();
            window.URL.revokeObjectURL(url);
            setGenerating(false);
            onClose();
            return;
          }
        } catch (e) {
          console.error("Cloud function failed, falling back to client-side generation", e);
        }
      }

      // Generate PDF client-side (demo mode or fallback)
      const alert = data?.alert || { id: alertId, type: 'sos', details: 'SOS Alert', timestamp: new Date().toISOString() };
      const tourist = data?.tourist || { name: 'Unknown', email: 'N/A', touristId: 'N/A' };

      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.getWidth();

      // Helper function
      const centerText = (text, y, size = 12) => {
        doc.setFontSize(size);
        const textWidth = doc.getStringUnitWidth(text) * size / doc.internal.scaleFactor;
        doc.text(text, (pageWidth - textWidth) / 2, y);
      };

      // Header
      doc.setFont('helvetica', 'bold');
      centerText('TOURHELP', 25, 24);
      doc.setFont('helvetica', 'normal');
      centerText('Smart Tourist Safety Monitoring System', 33, 10);

      // Title
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(204, 0, 0);
      centerText('ELECTRONIC FIRST INFORMATION REPORT (e-FIR)', 48, 14);
      doc.setTextColor(0, 0, 0);

      // Divider
      doc.setDrawColor(200);
      doc.line(20, 55, pageWidth - 20, 55);

      let y = 68;
      const leftMargin = 25;

      // Report Details
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('REPORT DETAILS', leftMargin, y);
      y += 8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      const addField = (label, value) => {
        doc.setFont('helvetica', 'bold');
        doc.text(`${label}: `, leftMargin, y);
        doc.setFont('helvetica', 'normal');
        doc.text(value || 'N/A', leftMargin + 45, y);
        y += 6;
      };

      addField('Report ID', alertId.toUpperCase());
      addField('Report Date', new Date().toLocaleString('en-IN'));
      addField('Alert Type', (alert.type || 'unknown').toUpperCase());
      addField('Status', (alert.status || 'active').toUpperCase());
      addField('Risk Level', alert.riskLevel ? `${alert.riskLevel}/10` : 'N/A');
      y += 6;

      // Tourist Information
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('TOURIST INFORMATION', leftMargin, y);
      y += 8;
      doc.setFontSize(10);

      addField('Name', tourist.name);
      addField('Email', tourist.email);
      addField('Tourist ID', tourist.touristId);
      addField('Language', tourist.language || 'en');
      if (tourist.tripItinerary) {
        addField('Trip Start', tourist.tripItinerary.startDate);
        addField('Trip End', tourist.tripItinerary.endDate);
        addField('Destinations', (tourist.tripItinerary.destinations || []).join(', '));
      }
      y += 6;

      // Emergency Contacts
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('EMERGENCY CONTACTS', leftMargin, y);
      y += 8;
      doc.setFontSize(10);

      if (tourist.emergencyContacts?.length > 0) {
        tourist.emergencyContacts.forEach((contact, i) => {
          addField(`Contact ${i + 1}`, `${contact.name} (${contact.relation}) - ${contact.phone}`);
        });
      } else {
        doc.setFont('helvetica', 'normal');
        doc.text('No emergency contacts on file', leftMargin, y);
        y += 6;
      }
      y += 6;

      // Incident Details
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.text('INCIDENT DETAILS', leftMargin, y);
      y += 8;
      doc.setFontSize(10);

      addField('Description', alert.details);
      addField('Time', new Date(alert.timestamp).toLocaleString('en-IN'));

      if (alert.locationData) {
        addField('Latitude', String(alert.locationData.lat));
        addField('Longitude', String(alert.locationData.lng));
        addField('Google Maps', `maps.google.com/?q=${alert.locationData.lat},${alert.locationData.lng}`);
      }

      if (alert.notifiedContacts?.length > 0) {
        addField('Notified', alert.notifiedContacts.join(', '));
      }
      y += 10;

      // Footer divider
      doc.line(20, y, pageWidth - 20, y);
      y += 8;

      doc.setFontSize(8);
      doc.setTextColor(100);
      centerText('This is an electronically generated report by TourHelp Safety System.', y);
      centerText('This document serves as a preliminary incident report for official filing.', y + 5);

      // Save PDF
      doc.save(`eFIR-${alertId}.pdf`);
    } catch (err) {
      console.error('PDF generation error:', err);
      alert('Failed to generate PDF: ' + err.message);
    }

    setGenerating(false);
    onClose();
  };

  return (
    <div style={{
      position: 'fixed',
      inset: 0,
      background: 'rgba(0,0,0,0.7)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1000,
      backdropFilter: 'blur(4px)',
    }}>
      <div className="card" style={{ maxWidth: '500px', width: '90%' }}>
        <div className="card-header">
          <h3 className="card-title">📄 Generate e-FIR Report</h3>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>✕</button>
        </div>

        <div style={{ margin: '16px 0' }}>
          <p style={{ color: 'var(--color-text-secondary)', fontSize: '14px', lineHeight: '1.6' }}>
            Generate an Electronic First Information Report (e-FIR) for alert{' '}
            <code style={{
              background: 'var(--color-bg-glass)',
              padding: '2px 6px',
              borderRadius: '4px',
              fontSize: '12px',
            }}>
              {alertId}
            </code>
          </p>

          {data?.alert && (
            <div style={{
              marginTop: '16px',
              padding: '12px',
              background: 'var(--color-bg-glass)',
              borderRadius: '8px',
              fontSize: '13px',
            }}>
              <div><strong>Type:</strong> {data.alert.type?.toUpperCase()}</div>
              <div><strong>Tourist:</strong> {data.tourist?.name || 'N/A'}</div>
              <div><strong>Details:</strong> {data.alert.details}</div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button
            className="btn btn-primary"
            onClick={generatePDF}
            disabled={generating}
          >
            {generating ? '⏳ Generating...' : '📥 Download PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
