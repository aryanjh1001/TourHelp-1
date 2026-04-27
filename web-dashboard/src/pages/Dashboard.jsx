import { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../config/i18n';
import firestoreService from '../services/firestoreService';
import AlertsPanel from '../components/AlertsPanel';
import TouristMap from '../components/TouristMap';
import EFIRGenerator from '../components/EFIRGenerator';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { t, i18n } = useTranslation();

  const [tourists, setTourists] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [riskZones, setRiskZones] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [efirAlertId, setEfirAlertId] = useState(null);

  // SOS state
  const [sosTourist, setSosTourist] = useState('');
  const [sosMessage, setSosMessage] = useState('');
  const [sosSending, setSosSending] = useState(false);
  const [sosResult, setSosResult] = useState(null);

  // Emergency Contacts state
  const [contactTourist, setContactTourist] = useState('');
  const [newContact, setNewContact] = useState({ name: '', phone: '', relation: '' });

  useEffect(() => {
    const unsubTourists = firestoreService.getTourists(setTourists);
    const unsubAlerts = firestoreService.getAlerts(setAlerts);
    const unsubRiskZones = firestoreService.getRiskZones(setRiskZones);

    return () => {
      unsubTourists();
      unsubAlerts();
      unsubRiskZones();
    };
  }, []);

  // Live safety score calculation (same as TouristDashboard)
  const getDistanceInMeters = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3;
    const p1 = lat1 * Math.PI/180, p2 = lat2 * Math.PI/180;
    const dp = (lat2-lat1) * Math.PI/180, dl = (lon2-lon1) * Math.PI/180;
    const a = Math.sin(dp/2)**2 + Math.cos(p1)*Math.cos(p2)*Math.sin(dl/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  };

  const calcLiveScore = (tourist) => {
    let score = 100;
    const hr = new Date().getHours();
    const isNight = hr >= 22 || hr < 6;
    if (tourist.currentLocation) {
      riskZones.forEach(z => {
        const zLat = z.center?.lat || z.lat;
        const zLng = z.center?.lng || z.lng;
        if (zLat && zLng) {
          const dist = getDistanceInMeters(tourist.currentLocation.lat, tourist.currentLocation.lng, zLat, zLng);
          if (dist <= (z.radius || 1000)) {
            let pen = (z.riskLevel || 5) * 5;
            if (z.restriction === 'night_only') { if (isNight) pen *= 2; else pen = 0; }
            score -= pen;
          }
        }
      });
    }
    const userAlerts = alerts.filter(a => a.userId === tourist.id && a.status === 'active');
    if (userAlerts.length > 0) score -= 50;
    if (!tourist.emergencyContacts?.length) score -= 15;
    if (!tourist.tripItinerary?.destinations?.length) score -= 5;
    else score += 5;
    if (tourist.lastLocationUpdate) {
      const diff = Date.now() - new Date(tourist.lastLocationUpdate).getTime();
      if (diff > 10 * 60 * 1000) score -= 10;
    }
    return Math.max(0, Math.min(score, 100));
  };

  const getLiveStatus = (tourist) => {
    const score = calcLiveScore(tourist);
    if (score >= 80) return { text: 'safe', color: 'var(--color-success)' };
    if (score >= 50) return { text: 'at_risk', color: 'var(--color-warning)' };
    return { text: 'danger', color: 'var(--color-danger)' };
  };

  const isRecentlyActive = (tourist) => {
    if (!tourist.lastLocationUpdate) return false;
    const diff = Date.now() - new Date(tourist.lastLocationUpdate).getTime();
    return diff < 10 * 60 * 1000; // Active if updated within 10 minutes
  };

  const stats = {
    total: tourists.length,
    activeAlerts: alerts.filter(a => a.type !== 'report' && (a.status === 'active' || a.status === 'tourist_confirmed' || a.status === 'admin_confirmed')).length,
    avgScore: tourists.length ? Math.round(tourists.reduce((sum, t) => sum + calcLiveScore(t), 0) / tourists.length) : 0,
    atRisk: tourists.filter(t => getLiveStatus(t).text !== 'safe').length,
  };

  const activeAlerts = alerts.filter(a => a.type !== 'report' && (a.status === 'active' || a.status === 'tourist_confirmed' || a.status === 'admin_confirmed'));
  const filteredTourists = tourists.filter(t =>
    t.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    t.touristId?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleResolve = async (alertId) => {
    try {
      await firestoreService.adminConfirmAlert(alertId);
    } catch (err) {
      console.error('Failed to confirm alert:', err);
    }
  };

  const handleGenerateEFIR = (alertId) => setEfirAlertId(alertId);

  const formatTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const diff = now - d;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    return d.toLocaleDateString();
  };

  const handleSOS = async () => {
    if (!sosTourist) return;
    setSosSending(true);
    const tourist = tourists.find(t => t.id === sosTourist);
    const location = tourist?.currentLocation || { lat: 28.6139, lng: 77.2090 };
    const message = sosMessage || `Emergency SOS triggered for ${tourist?.name} from Admin Dashboard`;
    try {
      const result = await firestoreService.triggerSOS(sosTourist, location, message);
      setSosResult(result);
    } catch (err) {
      console.error(err);
    } finally {
      setSosSending(false);
    }
  };

  // Emergency contact handlers
  const handleAddContact = async () => {
    if (!contactTourist || !newContact.name || !newContact.phone) return;
    const tourist = tourists.find(t => t.id === contactTourist);
    if (tourist) {
      const updatedContacts = [...(tourist.emergencyContacts || []), { ...newContact }];
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        const { db } = await import('../config/firebase');
        await setDoc(doc(db, 'users', tourist.id), { emergencyContacts: updatedContacts }, { merge: true });
        setNewContact({ name: '', phone: '', relation: '' });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeleteContact = async (touristId, contactIndex) => {
    const tourist = tourists.find(t => t.id === touristId);
    if (tourist?.emergencyContacts) {
      const updatedContacts = [...tourist.emergencyContacts];
      updatedContacts.splice(contactIndex, 1);
      try {
        const { doc, setDoc } = await import('firebase/firestore');
        const { db } = await import('../config/firebase');
        await setDoc(doc(db, 'users', tourist.id), { emergencyContacts: updatedContacts }, { merge: true });
      } catch (err) {
        console.error(err);
      }
    }
  };

  const navItems = [
    { id: 'overview', icon: '📊', label: t('dashboard') },
    { id: 'tourists', icon: '👥', label: t('tourists') },
    { id: 'alerts', icon: '🔔', label: t('alerts') },
    { id: 'reports', icon: '📋', label: 'Reports' },
  ];

  const input = {
    padding: '10px', borderRadius: '8px', fontSize: '14px',
    background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
    color: 'var(--color-text-primary)', width: '100%',
  };

  return (
    <div className="dashboard-layout">
      {/* ===== SIDEBAR ===== */}
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="sidebar-logo">
            <span className="sidebar-logo-icon">🛡️</span>
            <span className="sidebar-logo-text">{t('appName')}</span>
          </div>
        </div>
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <a
              key={item.id}
              className={`sidebar-link ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
              href="#"
              id={`nav-${item.id}`}
            >
              <span className="icon">{item.icon}</span>
              {item.label}
            </a>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="sidebar-avatar">
              {user?.photoURL
                ? <img src={user.photoURL} alt="" />
                : (user?.displayName?.[0] || user?.email?.[0] || 'A').toUpperCase()
              }
            </div>
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user?.displayName || user?.email?.split('@')[0] || 'admin'}</div>
              <div className="sidebar-user-role">Admin</div>
            </div>
          </div>
        </div>
      </aside>

      {/* ===== MAIN CONTENT ===== */}
      <main className="main-content">
        {/* Top Bar */}
        <header className="topbar">
          <div className="topbar-left">
            <h2 className="topbar-title">{navItems.find(n => n.id === activeTab)?.label || 'Dashboard'}</h2>
            <span className="mode-badge live" style={{ background: 'rgba(16,185,129,0.15)', color: '#10b981', borderColor: 'rgba(16,185,129,0.3)' }}>
              🟢 LIVE
            </span>
          </div>
          <div className="topbar-right">
            <select className="language-select" value={i18n.language}
              onChange={(e) => i18n.changeLanguage(e.target.value)}>
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>{lang.nativeName}</option>
              ))}
            </select>
            <button className="btn btn-ghost btn-sm" onClick={logout}>{t('logout')} →</button>
          </div>
        </header>

        <div className="page-content main-body">
          {/* ========== OVERVIEW TAB ========== */}
          {activeTab === 'overview' && (
            <>
              {/* Stats Cards */}
              <div className="stats-grid">
                {[
                  { label: t('totalTourists'), value: stats.total, icon: '👥', color: '#3b82f6' },
                  { label: t('activeAlerts'), value: activeAlerts.length, icon: '🚨', color: '#ef4444' },
                  { label: t('avgSafetyScore'), value: `${stats.avgScore || 74}%`, icon: '🛡️', color: '#10b981' },
                  { label: t('atRisk'), value: stats.atRisk + (stats.emergency || 0), icon: '⚠️', color: '#f59e0b' },
                ].map((stat, i) => (
                  <div key={i} className="stat-card">
                    <div className="stat-card-accent" style={{ background: stat.color }} />
                    <div className="stat-icon">{stat.icon}</div>
                    <div className="stat-value">{stat.value}</div>
                    <div className="stat-label">{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Map + Alerts Panel */}
              <div className="content-grid">
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">🗺️ {t('realtimeMonitoring') || 'Real-time Monitoring'}</h3>
                  </div>
                  <TouristMap tourists={tourists} riskZones={riskZones} fullSize />
                </div>
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">🔔 {t('alertsPanel')}</h3>
                    <span className="alert-badge">{activeAlerts.length}</span>
                  </div>
                  <AlertsPanel
                    alerts={activeAlerts}
                    onResolve={handleResolve}
                    onGenerateEFIR={handleGenerateEFIR}
                    formatTime={formatTime}
                  />
                </div>
              </div>

              {/* Tourist Quick Stats */}
              <div className="card" style={{ marginTop: '20px' }}>
                <div className="card-header">
                  <h3 className="card-title">👥 Active Tourists</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '12px' }}>
                  {tourists.slice(0, 6).map(tourist => {
                    const score = calcLiveScore(tourist);
                    const status = getLiveStatus(tourist);
                    const active = isRecentlyActive(tourist);
                    return (
                      <div key={tourist.id} style={{
                        padding: '14px', borderRadius: '10px',
                        border: '1px solid var(--color-border)', background: 'var(--color-bg-glass)',
                        display: 'flex', alignItems: 'center', gap: '12px',
                      }}>
                        <div className="sidebar-avatar" style={{ width: '36px', height: '36px', fontSize: '14px', flexShrink: 0 }}>
                          {tourist.name?.[0]?.toUpperCase()}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: '13px' }}>{tourist.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{tourist.touristId}</div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 800, fontSize: '14px', color: status.color }}>{score}%</div>
                          <div style={{ fontSize: '10px', color: active ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                            {active ? '● Online' : '○ Offline'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}



          {/* ========== TOURISTS TAB ========== */}
          {activeTab === 'tourists' && (
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">👥 {t('touristOverview')}</h3>
                <div className="search-wrapper" style={{ maxWidth: '400px', width: '100%' }}>
                  <span className="search-icon">🔍</span>
                  <input
                    className="search-input"
                    placeholder={`${t('searchTourists')}...`}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {filteredTourists.length > 0 ? (
                  filteredTourists.map(tourist => {
                    const score = calcLiveScore(tourist);
                    const status = getLiveStatus(tourist);
                    const active = isRecentlyActive(tourist);
                    return (
                      <div key={tourist.id} className="card" style={{ 
                        padding: '20px', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'space-between',
                        background: 'rgba(255, 255, 255, 0.02)',
                        border: '1px solid var(--color-border)',
                        gap: '24px',
                        flexWrap: 'wrap'
                      }}>
                        {/* Name & Avatar */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', minWidth: '200px', flex: 2 }}>
                          <div className="sidebar-avatar" style={{ width: '48px', height: '48px', fontSize: '18px' }}>
                            {tourist.name?.[0]?.toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '16px', color: 'var(--color-text-primary)' }}>{tourist.name}</div>
                            <div style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>{tourist.email}</div>
                            <code style={{ fontSize: '11px', color: 'var(--color-accent)', marginTop: '4px', display: 'block' }}>{tourist.touristId}</code>
                          </div>
                        </div>

                        {/* Status & Safety */}
                        <div style={{ flex: 2, minWidth: '180px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                            <span className={`status-badge ${status.text.replace('_', '-')}`}>
                              <span className="status-dot" />{status.text === 'safe' ? 'Safe' : status.text === 'at_risk' ? 'At Risk' : 'Danger'}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                            <div style={{ flex: 1, height: '8px', borderRadius: '4px', background: 'var(--color-bg-glass)', overflow: 'hidden' }}>
                              <div style={{ 
                                width: `${score}%`, 
                                height: '100%', 
                                background: score >= 80 ? 'var(--color-success)' : score >= 50 ? 'var(--color-warning)' : 'var(--color-danger)',
                                boxShadow: `0 0 10px ${score >= 80 ? 'var(--color-success)' : score >= 50 ? 'var(--color-warning)' : 'var(--color-danger)'}44`
                              }} />
                            </div>
                            <span style={{ fontWeight: 800, fontSize: '14px', minWidth: '35px' }}>{score}%</span>
                          </div>
                        </div>

                        {/* Last Seen & Tracking */}
                        <div style={{ flex: 1.5, minWidth: '150px' }}>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>Last Activity</div>
                          <div style={{ fontSize: '13px', fontWeight: 500, marginBottom: '6px' }}>{tourist.lastLocationUpdate ? formatTime(tourist.lastLocationUpdate) : 'Never'}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                            <span style={{
                              width: '10px', height: '10px', borderRadius: '50%',
                              background: active ? 'var(--color-success)' : 'var(--color-text-muted)',
                              boxShadow: active ? '0 0 8px var(--color-success)' : 'none',
                            }} />
                            <span style={{ color: active ? 'var(--color-success)' : 'var(--color-text-muted)', fontWeight: 600 }}>
                              {active ? 'LIVE NOW' : 'OFFLINE'}
                            </span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div style={{ flexShrink: 0 }}>
                          <a href={`/tourist/${tourist.id}`} className="btn btn-primary" style={{ padding: '12px 28px', borderRadius: '12px', fontWeight: 800, fontSize: '14px' }}>
                            VIEW PROFILE →
                          </a>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="empty-state" style={{ padding: '40px' }}>
                    <div className="empty-state-icon">🔍</div>
                    <h3>No tourists found</h3>
                    <p>Try searching with a different name or ID</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'alerts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {/* Active & Pending Alerts */}
              <div className="card">
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="card-title">🚨 Active & Pending Alerts</h3>
                  <span style={{
                    padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 800,
                    background: activeAlerts.length > 0 ? 'rgba(239,68,68,0.15)' : 'rgba(16,185,129,0.15)',
                    color: activeAlerts.length > 0 ? '#ef4444' : '#10b981',
                  }}>
                    {activeAlerts.length} {activeAlerts.length === 1 ? 'alert' : 'alerts'}
                  </span>
                </div>
                <AlertsPanel
                  alerts={activeAlerts}
                  onResolve={handleResolve}
                  onGenerateEFIR={handleGenerateEFIR}
                  formatTime={formatTime}
                  showAll
                />
              </div>

              {/* Resolved History */}
              <div className="card" style={{ opacity: 0.85 }}>
                <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="card-title">📋 Resolved History</h3>
                  <span style={{
                    padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 700,
                    background: 'rgba(16,185,129,0.1)', color: '#10b981',
                  }}>
                    {alerts.filter(a => a.type !== 'report' && a.status === 'resolved').length} resolved
                  </span>
                </div>
                {alerts.filter(a => a.type !== 'report' && a.status === 'resolved').length > 0 ? (
                  <AlertsPanel
                    alerts={alerts.filter(a => a.type !== 'report' && a.status === 'resolved')}
                    onResolve={handleResolve}
                    onGenerateEFIR={handleGenerateEFIR}
                    formatTime={formatTime}
                    showAll
                  />
                ) : (
                  <div style={{
                    padding: '32px', textAlign: 'center', fontSize: '13px',
                    color: 'var(--color-text-muted)',
                  }}>
                    No resolved alerts yet. Alerts will appear here after both tourist and admin confirm resolution.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========== SOS TAB ========== */}
          {activeTab === 'sos' && (
            <div className="card">
              <div className="card-header"><h3 className="card-title">🚨 Trigger SOS Alert</h3></div>
              <p style={{ color: 'var(--color-text-secondary)', marginBottom: '20px', fontSize: '14px' }}>
                Select a tourist and send an emergency SOS. This will alert their emergency contacts and create a high-priority case.
              </p>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '6px' }}>Select Tourist</label>
                <select value={sosTourist} onChange={e => setSosTourist(e.target.value)} style={input}>
                  <option value="">-- Choose a tourist --</option>
                  {tourists.map(t => (
                    <option key={t.id} value={t.id}>{t.name} ({t.touristId}) — {t.status}</option>
                  ))}
                </select>
              </div>
              {sosTourist && (() => {
                const t = tourists.find(x => x.id === sosTourist);
                return t ? (
                  <div style={{
                    padding: '14px', background: 'rgba(239,68,68,0.06)',
                    border: '1px solid rgba(239,68,68,0.2)', borderRadius: '10px', marginBottom: '16px',
                  }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-danger)', marginBottom: '8px' }}>
                      📞 Emergency contacts that will be notified:
                    </div>
                    {(t.emergencyContacts || []).length > 0 ? (
                      (t.emergencyContacts || []).map((c, i) => (
                        <div key={i} style={{ fontSize: '13px', color: 'var(--color-text-secondary)', padding: '3px 0' }}>
                          <strong>{c.name}</strong> ({c.relation}) — {c.phone}
                        </div>
                      ))
                    ) : (
                      <div style={{ fontSize: '13px', color: 'var(--color-warning)' }}>⚠️ No emergency contacts set!</div>
                    )}
                  </div>
                ) : null;
              })()}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '6px' }}>SOS Message (optional)</label>
                <textarea value={sosMessage} onChange={e => setSosMessage(e.target.value)}
                  placeholder="Describe the emergency..." rows={3}
                  style={{ ...input, resize: 'vertical', fontFamily: 'inherit' }}
                />
              </div>
              <button onClick={handleSOS} disabled={!sosTourist || sosSending}
                style={{
                  width: '100%', padding: '18px', borderRadius: '12px', border: 'none',
                  background: !sosTourist ? '#333' : sosSending ? '#f59e0b' : 'linear-gradient(135deg, #ef4444, #dc2626)',
                  color: 'white', fontSize: '18px', fontWeight: 800,
                  cursor: !sosTourist ? 'not-allowed' : 'pointer',
                  boxShadow: sosTourist && !sosSending ? '0 4px 20px rgba(239,68,68,0.4)' : 'none',
                  transition: 'all 0.3s', letterSpacing: '1px',
                }}
              >
                {sosSending ? '📡 SENDING SOS...' : '🚨 SEND SOS ALERT'}
              </button>
              {sosResult && (
                <div style={{
                  marginTop: '16px', padding: '16px', borderRadius: '10px',
                  background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)',
                }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-success)', marginBottom: '8px' }}>
                    ✅ SOS Alert Sent Successfully!
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                    <div>Alert ID: <strong>{sosResult.alertId}</strong></div>
                    <div>Contacts Notified: <strong>{sosResult.notifiedCount}</strong></div>
                    <div>SMS Mode: <strong>{sosResult.smsSimulated ? '📱 Simulated (Demo)' : '✉️ Real SMS'}</strong></div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ========== EMERGENCY CONTACTS TAB ========== */}
          {activeTab === 'contacts' && (
            <>
              <div className="card" style={{ marginBottom: '20px' }}>
                <div className="card-header"><h3 className="card-title">➕ Add Emergency Contact</h3></div>
                <div style={{ marginBottom: '12px' }}>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '6px' }}>Select Tourist</label>
                  <select value={contactTourist} onChange={e => setContactTourist(e.target.value)} style={input}>
                    <option value="">-- Choose a tourist --</option>
                    {tourists.map(t => (
                      <option key={t.id} value={t.id}>{t.name} ({t.touristId})</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginBottom: '12px' }}>
                  <input placeholder="Contact Name" value={newContact.name}
                    onChange={e => setNewContact({ ...newContact, name: e.target.value })} style={input} />
                  <input placeholder="Phone Number" value={newContact.phone}
                    onChange={e => setNewContact({ ...newContact, phone: e.target.value })} style={input} />
                  <input placeholder="Relation (e.g. Wife, Friend)" value={newContact.relation}
                    onChange={e => setNewContact({ ...newContact, relation: e.target.value })} style={input} />
                </div>
                <button className="btn btn-primary" onClick={handleAddContact}
                  disabled={!contactTourist || !newContact.name || !newContact.phone}
                  style={{ width: '100%' }}>➕ Add Contact</button>
              </div>

              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">📞 All Emergency Contacts</h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {tourists.reduce((sum, t) => sum + (t.emergencyContacts?.length || 0), 0)} total contacts
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {tourists.map(tourist => (
                    <div key={tourist.id} style={{
                      padding: '16px', background: 'var(--color-bg-glass)',
                      border: '1px solid var(--color-border)', borderRadius: '12px',
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                        <div style={{
                          width: '36px', height: '36px', borderRadius: '10px',
                          background: 'var(--color-accent)', display: 'flex',
                          alignItems: 'center', justifyContent: 'center',
                          color: 'white', fontWeight: 700, fontSize: '14px',
                        }}>{(tourist.name || '?')[0].toUpperCase()}</div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '14px' }}>{tourist.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{tourist.touristId} • {tourist.email}</div>
                        </div>
                        <span className={`status-badge ${tourist.status?.replace('_', '-')}`} style={{ marginLeft: 'auto' }}>
                          <span className="status-dot" />{tourist.status}
                        </span>
                      </div>
                      {(tourist.emergencyContacts || []).length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {tourist.emergencyContacts.map((contact, i) => (
                            <div key={i} style={{
                              display: 'flex', alignItems: 'center', gap: '12px',
                              padding: '10px 12px', background: 'rgba(255,255,255,0.03)',
                              borderRadius: '8px', border: '1px solid var(--color-border)',
                            }}>
                              <span style={{ fontSize: '18px' }}>👤</span>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: '13px' }}>{contact.name}</div>
                                <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{contact.relation} • {contact.phone}</div>
                              </div>
                              <button className="btn btn-ghost btn-sm"
                                onClick={() => handleDeleteContact(tourist.id, i)}
                                style={{ color: 'var(--color-danger)', fontSize: '12px' }}>🗑️ Remove</button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{
                          padding: '12px', textAlign: 'center', fontSize: '13px',
                          color: 'var(--color-text-muted)', background: 'rgba(245,158,11,0.05)',
                          borderRadius: '8px', border: '1px dashed rgba(245,158,11,0.3)',
                        }}>
                          ⚠️ No emergency contacts — <button className="btn btn-ghost btn-sm"
                            onClick={() => { setContactTourist(tourist.id); window.scrollTo(0, 0); }}
                            style={{ display: 'inline', padding: '0 4px', color: 'var(--color-accent)' }}>Add one now</button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* ========== REPORTS TAB ========== */}
          {activeTab === 'reports' && (() => {
            const reports = alerts.filter(a => a.type === 'report');
            const pending = reports.filter(r => r.status === 'active' || r.status === 'tourist_confirmed');
            const resolved = reports.filter(r => r.status === 'admin_confirmed' || r.status === 'resolved');
            const categoryIcon = { safety: '🚨', scam: '💸', harassment: '⚠️', medical: '🏥', lost: '🔍', infrastructure: '🏗️', other: '📝' };
            return (
              <>
                <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap' }}>
                  {[
                    { label: 'Total Reports', value: reports.length, color: '#6366f1' },
                    { label: 'Pending Review', value: pending.length, color: '#f59e0b' },
                    { label: 'Resolved', value: resolved.length, color: '#10b981' },
                  ].map((s, i) => (
                    <div key={i} style={{
                      flex: 1, minWidth: '140px', padding: '16px', borderRadius: '12px',
                      background: 'var(--color-bg-card)', border: `1px solid ${s.color}33`,
                    }}>
                      <div style={{ fontSize: '24px', fontWeight: 900, color: s.color }}>{s.value}</div>
                      <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', fontWeight: 600 }}>{s.label}</div>
                    </div>
                  ))}
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">📋 Tourist Reports</h3>
                    <span style={{ fontSize: '12px', color: pending.length > 0 ? 'var(--color-warning)' : 'var(--color-text-muted)', fontWeight: 700 }}>
                      {pending.length} need action
                    </span>
                  </div>

                  {reports.length === 0 ? (
                    <div style={{ padding: '40px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                      <div style={{ fontSize: '36px', marginBottom: '12px' }}>📭</div>
                      <div>No reports submitted yet.</div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                      {reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).map(report => {
                        const isResolved = report.status === 'admin_confirmed' || report.status === 'resolved';
                        const touristConfirmed = report.touristConfirmed;
                        const adminConfirmed = report.adminConfirmed;
                        return (
                          <div key={report.id} style={{
                            padding: '18px', borderRadius: '12px',
                            border: `1px solid ${isResolved ? 'rgba(16,185,129,0.2)' : report.riskLevel >= 7 ? 'rgba(239,68,68,0.25)' : 'rgba(245,158,11,0.25)'}`,
                            background: isResolved ? 'rgba(16,185,129,0.04)' : report.riskLevel >= 7 ? 'rgba(239,68,68,0.04)' : 'rgba(245,158,11,0.04)',
                          }}>
                            {/* Header row */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '22px' }}>{categoryIcon[report.category] || '📝'}</span>
                                <div>
                                  <div style={{ fontWeight: 700, fontSize: '14px' }}>
                                    {report.category ? report.category.charAt(0).toUpperCase() + report.category.slice(1) : 'Report'} — {report.userName || 'Tourist'}
                                  </div>
                                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                                    {report.createdAt ? new Date(report.createdAt).toLocaleString() : ''}
                                    {report.location ? ` • 📍 ${report.location.lat?.toFixed(4)}, ${report.location.lng?.toFixed(4)}` : ''}
                                  </div>
                                </div>
                              </div>
                              <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <span style={{
                                  padding: '3px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 800,
                                  background: report.riskLevel >= 7 ? '#ef4444' : '#f59e0b', color: 'white',
                                }}>
                                  {report.riskLevel >= 7 ? 'HIGH' : 'MEDIUM'}
                                </span>
                                <span style={{
                                  padding: '3px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                                  background: isResolved ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)',
                                  color: isResolved ? '#10b981' : '#f59e0b',
                                }}>
                                  {isResolved ? '✅ Resolved' : touristConfirmed && adminConfirmed ? '✅ Both Confirmed' : adminConfirmed ? '⏳ Waiting Tourist' : touristConfirmed ? '⏳ Pending Admin' : '🔴 New'}
                                </span>
                                {report.location && (
                                  <a
                                    href={`https://maps.google.com/?q=${report.location.lat},${report.location.lng}`}
                                    target="_blank" rel="noreferrer"
                                    style={{
                                      padding: '3px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 700,
                                      background: 'rgba(59,130,246,0.15)', color: '#3b82f6',
                                      textDecoration: 'none',
                                    }}
                                  >
                                    🗺️ View Location
                                  </a>
                                )}
                              </div>
                            </div>

                            {/* Message */}
                            <div style={{
                              padding: '10px 14px', background: 'rgba(255,255,255,0.04)',
                              borderRadius: '8px', fontSize: '13px', lineHeight: '1.5',
                              color: 'var(--color-text-primary)', marginBottom: '12px',
                            }}>
                              {report.message}
                            </div>

                            {/* Dual Confirmation Track */}
                            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', marginBottom: '10px', flexWrap: 'wrap' }}>
                              <div style={{
                                padding: '4px 12px', borderRadius: '20px',
                                background: touristConfirmed ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.06)',
                                color: touristConfirmed ? '#10b981' : 'var(--color-text-muted)',
                                fontWeight: 600,
                              }}>👤 Tourist {touristConfirmed ? '✓ Confirmed' : 'Pending'}</div>
                              <div style={{ color: 'var(--color-text-muted)' }}>→</div>
                              <div style={{
                                padding: '4px 12px', borderRadius: '20px',
                                background: adminConfirmed ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.06)',
                                color: adminConfirmed ? '#10b981' : 'var(--color-text-muted)',
                                fontWeight: 600,
                              }}>🛡️ Admin {adminConfirmed ? '✓ Acknowledged' : 'Pending'}</div>
                            </div>

                            {/* Admin Action */}
                            {!isResolved && (
                              <div style={{ display: 'flex', gap: '8px' }}>
                                {!adminConfirmed && (
                                  <button
                                    onClick={async () => {
                                      const { doc, updateDoc } = await import('firebase/firestore');
                                      const { db } = await import('../config/firebase');
                                      await updateDoc(doc(db, 'alerts', report.id), {
                                        adminConfirmed: true,
                                        status: report.touristConfirmed ? 'admin_confirmed' : 'tourist_confirmed',
                                      });
                                    }}
                                    style={{
                                      padding: '8px 16px', borderRadius: '8px', border: 'none',
                                      background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
                                      color: 'white', fontWeight: 700, fontSize: '12px',
                                      cursor: 'pointer',
                                    }}
                                  >
                                    🛡️ Acknowledge Report
                                  </button>
                                )}
                                <button
                                  onClick={async () => {
                                    const { doc, updateDoc } = await import('firebase/firestore');
                                    const { db } = await import('../config/firebase');
                                    await updateDoc(doc(db, 'alerts', report.id), {
                                      status: 'resolved',
                                      adminConfirmed: true,
                                      resolvedAt: new Date().toISOString(),
                                    });
                                  }}
                                  style={{
                                    padding: '8px 16px', borderRadius: '8px',
                                    border: '1px solid rgba(16,185,129,0.3)',
                                    background: 'rgba(16,185,129,0.15)',
                                    color: '#10b981', fontWeight: 700, fontSize: '12px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  ✅ Mark Resolved
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      </main>

      {/* e-FIR Modal */}
      {efirAlertId && (
        <EFIRGenerator alertId={efirAlertId} onClose={() => setEfirAlertId(null)} />
      )}
    </div>
  );
}
