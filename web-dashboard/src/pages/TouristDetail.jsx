import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

import firestoreService from '../services/firestoreService';
import EFIRGenerator from '../components/EFIRGenerator';
import { QRCodeCanvas } from 'qrcode.react';

export default function TouristDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [tourist, setTourist] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [riskZones, setRiskZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [efirAlertId, setEfirAlertId] = useState(null);

  useEffect(() => {
    firestoreService.getTourist(id).then(t => {
      setTourist(t);
      setLoading(false);
    });
    const unsub = firestoreService.getAlerts((allAlerts) => {
      setAlerts(allAlerts.filter(a => a.userId === id));
    });
    const unsubZones = firestoreService.getRiskZones(setRiskZones);
    return () => { unsub(); unsubZones(); };
  }, [id]);

  // Live score calculation
  const calcLiveScore = () => {
    if (!tourist) return 0;
    let score = 100;
    const hr = new Date().getHours();
    const isNight = hr >= 22 || hr < 6;
    if (tourist.currentLocation) {
      riskZones.forEach(z => {
        const zLat = z.center?.lat || z.lat;
        const zLng = z.center?.lng || z.lng;
        if (zLat && zLng) {
          const R = 6371e3;
          const p1 = tourist.currentLocation.lat*Math.PI/180, p2 = zLat*Math.PI/180;
          const dp = (zLat-tourist.currentLocation.lat)*Math.PI/180;
          const dl = (zLng-tourist.currentLocation.lng)*Math.PI/180;
          const a = Math.sin(dp/2)**2 + Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;
          const dist = R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
          if (dist <= (z.radius || 1000)) {
            let pen = (z.riskLevel || 5) * 5;
            if (z.restriction === 'night_only') { if (isNight) pen *= 2; else pen = 0; }
            score -= pen;
          }
        }
      });
    }
    const activeAlerts = alerts.filter(a => a.status === 'active');
    if (activeAlerts.length > 0) score -= 50;
    if (!tourist.emergencyContacts?.length) score -= 15;
    if (!tourist.tripItinerary?.destinations?.length) score -= 5;
    else score += 5;
    if (tourist.lastLocationUpdate) {
      const diff = Date.now() - new Date(tourist.lastLocationUpdate).getTime();
      if (diff > 10 * 60 * 1000) score -= 10;
    }
    return Math.max(0, Math.min(score, 100));
  };

  const isActive = () => {
    if (!tourist?.lastLocationUpdate) return false;
    return (Date.now() - new Date(tourist.lastLocationUpdate).getTime()) < 10 * 60 * 1000;
  };

  const formatTime = (ts) => {
    if (!ts) return 'Never';
    const d = ts?.toDate ? ts.toDate() : new Date(ts);
    if (isNaN(d.getTime())) return 'Never';
    return d.toLocaleString();
  };

  const langMap = { en: 'English', hi: 'Hindi', te: 'Telugu', ta: 'Tamil', bn: 'Bengali', mr: 'Marathi', kn: 'Kannada', ml: 'Malayalam', gu: 'Gujarati', pa: 'Punjabi' };

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="spinner" />
        <p style={{ color: 'var(--color-text-secondary)' }}>Loading tourist data...</p>
      </div>
    );
  }

  if (!tourist) {
    return (
      <div className="loading-screen">
        <div className="empty-state">
          <div className="empty-state-icon">❓</div>
          <h3>Tourist not found</h3>
          <button className="btn btn-primary" onClick={() => navigate('/')}>
            ← {t('dashboard')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '32px', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Back button */}
      <button
        className="btn btn-ghost"
        onClick={() => navigate('/')}
        style={{ marginBottom: '24px' }}
        id="back-btn"
      >
        ← Back to {t('dashboard')}
      </button>

      {/* Header */}
      <div className="detail-header">
        <div className="detail-avatar">
          {(tourist.name || '?')[0].toUpperCase()}
        </div>
        <div className="detail-info">
          <h1>{tourist.name}</h1>
          <div className="detail-meta">
            <span>📧 {tourist.email}</span>
            <span>🆔 {tourist.touristId}</span>
            <span className={`status-badge ${(() => { const s = calcLiveScore(); return s >= 80 ? 'safe' : s >= 50 ? 'at-risk' : 'danger'; })()}`}>
              <span className="status-dot" />
              {(() => { const s = calcLiveScore(); return s >= 80 ? 'Safe' : s >= 50 ? 'At Risk' : 'Danger'; })()}
            </span>
          </div>
        </div>
      </div>

      {/* Info Grid */}
      <div className="detail-grid">
        {/* Profile Card */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">👤 {t('profile')}</h3>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">{t('safetyScore')}</div>
            <div className="detail-field-value">
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '120px', height: '8px',
                  background: 'var(--color-bg-glass)',
                  borderRadius: '4px', overflow: 'hidden'
                }}>
                  <div style={{
                    height: '100%',
                    width: `${calcLiveScore()}%`,
                    background: calcLiveScore() > 70
                      ? 'var(--color-success)'
                      : calcLiveScore() > 40
                        ? 'var(--color-warning)'
                        : 'var(--color-danger)',
                    borderRadius: '4px',
                  }} />
                </div>
                <strong>{calcLiveScore()}%</strong>
              </div>
            </div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">{t('language')}</div>
            <div className="detail-field-value">{langMap[tourist.language] || langMap[tourist.preferredLanguage] || 'English'}</div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">{t('tracking')}</div>
            <div className="detail-field-value">
              <span style={{
                width: '8px', height: '8px', borderRadius: '50%',
                display: 'inline-block', marginRight: '8px',
                background: isActive() ? 'var(--color-success)' : 'var(--color-text-muted)',
                boxShadow: isActive() ? '0 0 6px var(--color-success)' : 'none',
              }} />
              {isActive() ? 'Active' : 'Inactive'}
            </div>
          </div>
          <div className="detail-field">
            <div className="detail-field-label">{t('lastSeen')}</div>
            <div className="detail-field-value">{formatTime(tourist.lastLocationUpdate)}</div>
          </div>
          {tourist.currentLocation && (
            <div className="detail-field">
              <div className="detail-field-label">{t('location')}</div>
              <div className="detail-field-value">
                {tourist.currentLocation.lat.toFixed(4)}, {tourist.currentLocation.lng.toFixed(4)}
                <a
                  href={`https://maps.google.com/?q=${tourist.currentLocation.lat},${tourist.currentLocation.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ marginLeft: '8px', fontSize: '12px' }}
                >
                  Open in Maps →
                </a>
              </div>
            </div>
          )}
          {/* QR Code */}
          <div className="detail-field" style={{ borderTop: '1px solid var(--color-border)', paddingTop: '16px', marginTop: '8px' }}>
            <div className="detail-field-label">Digital QR Code</div>
            <div className="detail-field-value">
              <div style={{ background: 'white', padding: '8px', borderRadius: '8px', display: 'inline-block' }}>
                <QRCodeCanvas value={tourist.touristId || `TH-${new Date().getFullYear()}-${tourist.id?.substring(0,6).toUpperCase()}`} size={80} level="H" />
              </div>
            </div>
          </div>
        </div>

        {/* Trip Details */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">✈️ {t('tripDetails')}</h3>
          </div>
          {tourist.tripItinerary ? (
            <>
              <div className="detail-field">
                <div className="detail-field-label">Start Date</div>
                <div className="detail-field-value">{tourist.tripItinerary.startDate}</div>
              </div>
              <div className="detail-field">
                <div className="detail-field-label">End Date</div>
                <div className="detail-field-value">{tourist.tripItinerary.endDate}</div>
              </div>
              <div className="detail-field">
                <div className="detail-field-label">Destinations</div>
                <div className="detail-field-value">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {(tourist.tripItinerary.destinations || []).map((dest, i) => (
                      <span key={i} style={{
                        background: 'rgba(99, 102, 241, 0.12)',
                        color: 'var(--color-accent)',
                        padding: '3px 10px',
                        borderRadius: '12px',
                        fontSize: '12px',
                        fontWeight: 600,
                      }}>
                        📍 {dest}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </>
          ) : (
            <p style={{ color: 'var(--color-text-muted)' }}>No trip details available</p>
          )}
        </div>

        {/* Emergency Contacts */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">📞 {t('emergencyContacts')}</h3>
          </div>
          {(tourist.emergencyContacts || []).length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {tourist.emergencyContacts.map((contact, i) => (
                <div key={i} style={{
                  padding: '12px',
                  background: 'var(--color-bg-glass)',
                  borderRadius: '8px',
                  border: '1px solid var(--color-border)',
                }}>
                  <div style={{ fontWeight: 600, marginBottom: '4px' }}>{contact.name}</div>
                  <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                    {contact.relation} • {contact.phone}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--color-text-muted)' }}>No emergency contacts</p>
          )}
        </div>

        {/* Alerts History */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">🚨 Alert History</h3>
          </div>
          {alerts.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {alerts.map((alert) => (
                <div key={alert.id} style={{
                  padding: '12px',
                  background: 'var(--color-bg-glass)',
                  borderRadius: '8px',
                  border: '1px solid var(--color-border)',
                  borderLeft: `3px solid ${
                    alert.type === 'sos' ? 'var(--color-danger)'
                    : alert.type === 'geofence' ? 'var(--color-warning)'
                    : 'var(--color-info)'
                  }`,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '13px' }}>
                        {alert.type === 'sos' ? '🚨' : alert.type === 'geofence' ? '⚠️' : '🤖'} {alert.type.toUpperCase()}
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                        {alert.details}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className={`status-badge ${alert.status}`} style={{ marginBottom: '4px' }}>
                        {alert.status}
                      </span>
                      <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                        {formatTime(alert.timestamp)}
                      </div>
                    </div>
                  </div>
                  {alert.status === 'active' && (
                    <div style={{ marginTop: '8px', display: 'flex', gap: '6px' }}>
                      <button className="btn btn-ghost btn-sm" onClick={() => setEfirAlertId(alert.id)}>
                        📄 {t('generateEFIR')}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-state-icon">✅</div>
              <h3>{t('noAlerts')}</h3>
            </div>
          )}
        </div>
      </div>

      {efirAlertId && (
        <EFIRGenerator alertId={efirAlertId} onClose={() => setEfirAlertId(null)} />
      )}
    </div>
  );
}
