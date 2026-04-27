import { useTranslation } from 'react-i18next';

export default function AlertsPanel({ alerts, onResolve, onGenerateEFIR, formatTime, showAll = false }) {
  const { t } = useTranslation();

  const displayAlerts = showAll ? alerts : alerts.slice(0, 10);

  const getAlertTypeInfo = (type) => {
    if (type === 'sos') return { icon: '🚨', cls: 'sos', label: t('sosAlert') };
    if (type === 'geofence') return { icon: '⚠️', cls: 'geofence', label: t('geofenceAlert') };
    if (type === 'medical') return { icon: '🏥', cls: 'sos', label: 'Medical Emergency' };
    if (type?.includes('anomaly') || type?.includes('inactivity') || type?.includes('signal') || type?.includes('deviation'))
      return { icon: '🤖', cls: 'anomaly', label: t('anomalyAlert') };
    return { icon: '🔔', cls: 'anomaly', label: type || 'Unknown' };
  };

  const getStatusBadge = (alert) => {
    if (alert.status === 'resolved') {
      return { text: '✓ RESOLVED', bg: 'rgba(16,185,129,0.15)', color: '#10b981' };
    }
    if (alert.status === 'tourist_confirmed') {
      return { text: '👤 Tourist Confirmed Safe', bg: 'rgba(59,130,246,0.15)', color: '#3b82f6' };
    }
    if (alert.status === 'admin_confirmed') {
      return { text: '🛡️ Admin Confirmed', bg: 'rgba(139,92,246,0.15)', color: '#8b5cf6' };
    }
    return { text: '🔴 ACTIVE', bg: 'rgba(239,68,68,0.12)', color: '#ef4444' };
  };

  if (displayAlerts.length === 0) {
    return (
      <div className="empty-state">
        <div className="empty-state-icon">✅</div>
        <h3>{t('noAlerts')}</h3>
        <p>{t('allClear')}</p>
      </div>
    );
  }

  return (
    <div className="alerts-list">
      {displayAlerts.map((alert) => {
        const info = getAlertTypeInfo(alert.type);
        const badge = getStatusBadge(alert);
        const isFullyResolved = alert.status === 'resolved';
        const adminAlreadyConfirmed = alert.adminConfirmed === true;
        const touristConfirmed = alert.touristConfirmed === true;

        return (
          <div key={alert.id} className={`alert-item ${info.cls}`} style={{
            opacity: isFullyResolved ? 0.6 : 1,
          }}>
            <div className={`alert-icon ${info.cls}`}>{info.icon}</div>
            <div className="alert-content">
              <div className="alert-title" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {info.label}
                <span style={{
                  fontSize: '10px',
                  background: badge.bg,
                  color: badge.color,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontWeight: 700,
                }}>
                  {badge.text}
                </span>
              </div>
              <div className="alert-details">
                <strong>{alert.userName}</strong> — {alert.details || alert.message}
              </div>
              <div className="alert-time">{formatTime(alert.timestamp)}</div>

              {/* Confirmation status timeline */}
              {!isFullyResolved && (touristConfirmed || adminAlreadyConfirmed) && (
                <div style={{
                  marginTop: '8px', padding: '8px 12px', borderRadius: '8px',
                  background: 'rgba(255,255,255,0.03)', border: '1px dashed var(--color-border)',
                  fontSize: '11px', color: 'var(--color-text-muted)',
                }}>
                  {touristConfirmed && (
                    <div style={{ color: '#3b82f6', marginBottom: '2px' }}>
                      ✓ Tourist confirmed safe {alert.touristConfirmedAt?.toDate ? `at ${alert.touristConfirmedAt.toDate().toLocaleTimeString()}` : ''}
                    </div>
                  )}
                  {adminAlreadyConfirmed && (
                    <div style={{ color: '#8b5cf6' }}>
                      ✓ Admin confirmed {alert.adminConfirmedAt?.toDate ? `at ${alert.adminConfirmedAt.toDate().toLocaleTimeString()}` : ''}
                    </div>
                  )}
                  <div style={{ marginTop: '4px', fontStyle: 'italic', color: 'var(--color-warning)' }}>
                    ⏳ Waiting for {touristConfirmed ? 'admin' : 'tourist'} confirmation to fully resolve
                  </div>
                </div>
              )}

              {/* Action buttons */}
              {!isFullyResolved && (
                <div className="alert-actions" style={{ marginTop: '8px' }}>
                  {!adminAlreadyConfirmed ? (
                    <button
                      className="btn btn-success btn-sm"
                      onClick={() => onResolve(alert.id)}
                      style={{ fontWeight: 700 }}
                    >
                      🛡️ CONFIRM & RESOLVE
                    </button>
                  ) : (
                    <span style={{
                      padding: '4px 12px', borderRadius: '6px',
                      background: 'rgba(139,92,246,0.12)', color: '#8b5cf6',
                      fontSize: '11px', fontWeight: 700,
                    }}>
                      ✓ You confirmed — waiting for tourist
                    </span>
                  )}
                </div>
              )}

              {/* Fully resolved confirmation */}
              {isFullyResolved && (
                <div style={{
                  marginTop: '8px', padding: '8px 12px', borderRadius: '8px',
                  background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.2)',
                  fontSize: '11px', display: 'flex', flexDirection: 'column', gap: '2px',
                }}>
                  <div style={{ color: '#10b981', fontWeight: 700 }}>✓ Fully Resolved — Both parties confirmed</div>
                  {alert.touristConfirmedAt?.toDate && (
                    <div style={{ color: 'var(--color-text-muted)' }}>👤 Tourist: {alert.touristConfirmedAt.toDate().toLocaleString()}</div>
                  )}
                  {alert.adminConfirmedAt?.toDate && (
                    <div style={{ color: 'var(--color-text-muted)' }}>🛡️ Admin: {alert.adminConfirmedAt.toDate().toLocaleString()}</div>
                  )}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
