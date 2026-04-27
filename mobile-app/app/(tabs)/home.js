import { View, Text, ScrollView, StyleSheet, TouchableOpacity, RefreshControl } from 'react-native';
import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLocation } from '../../contexts/LocationContext';

export default function HomeScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { currentLocation, isTracking, nearbyRiskZones, inRiskZone } = useLocation();
  const [refreshing, setRefreshing] = useState(false);

  const safetyScore = user?.safetyScore || 92;
  const status = user?.status || 'safe';

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  }, []);

  const getScoreColor = (score) => {
    if (score >= 80) return '#10b981';
    if (score >= 50) return '#f59e0b';
    return '#ef4444';
  };

  const getStatusInfo = (status) => {
    switch (status) {
      case 'safe': return { icon: '✅', color: '#10b981', label: t('safe') };
      case 'at_risk': return { icon: '⚠️', color: '#f59e0b', label: t('atRisk') };
      case 'emergency': return { icon: '🚨', color: '#ef4444', label: t('emergency') };
      default: return { icon: '✅', color: '#10b981', label: t('safe') };
    }
  };

  const statusInfo = getStatusInfo(status);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6366f1" />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>{t('welcome')} 👋</Text>
          <Text style={styles.userName}>{user?.displayName || user?.name || 'Tourist'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusInfo.color + '20', borderColor: statusInfo.color + '40' }]}>
          <Text style={styles.statusIcon}>{statusInfo.icon}</Text>
          <Text style={[styles.statusText, { color: statusInfo.color }]}>{statusInfo.label}</Text>
        </View>
      </View>

      {/* Risk Zone Warning */}
      {inRiskZone && (
        <View style={styles.riskWarning}>
          <Text style={styles.riskWarningIcon}>⚠️</Text>
          <View>
            <Text style={styles.riskWarningTitle}>{t('riskZone')}</Text>
            <Text style={styles.riskWarningText}>{t('riskZoneMsg')}</Text>
          </View>
        </View>
      )}

      {/* Safety Score Card */}
      <View style={styles.scoreCard}>
        <Text style={styles.scoreLabel}>{t('safetyScore')}</Text>
        <View style={styles.scoreRow}>
          <Text style={[styles.scoreValue, { color: getScoreColor(safetyScore) }]}>
            {safetyScore}
          </Text>
          <Text style={styles.scoreUnit}>/ 100</Text>
        </View>
        <View style={styles.scoreBar}>
          <View style={[styles.scoreBarFill, {
            width: `${safetyScore}%`,
            backgroundColor: getScoreColor(safetyScore),
          }]} />
        </View>
        <Text style={styles.scoreHint}>
          {safetyScore >= 80 ? '🛡️ You are in a safe zone'
            : safetyScore >= 50 ? '⚡ Moderate risk detected'
            : '🚨 High risk area - Stay alert!'}
        </Text>
      </View>

      {/* Trip Details Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>✈️ {t('tripDetails')}</Text>
        {user?.tripItinerary ? (
          <>
            <View style={styles.tripRow}>
              <Text style={styles.tripLabel}>📅 Start</Text>
              <Text style={styles.tripValue}>{user.tripItinerary.startDate}</Text>
            </View>
            <View style={styles.tripRow}>
              <Text style={styles.tripLabel}>📅 End</Text>
              <Text style={styles.tripValue}>{user.tripItinerary.endDate}</Text>
            </View>
            <View style={styles.tripRow}>
              <Text style={styles.tripLabel}>📍 Places</Text>
              <View style={styles.destRow}>
                {(user.tripItinerary.destinations || []).map((d, i) => (
                  <View key={i} style={styles.destBadge}>
                    <Text style={styles.destText}>{d}</Text>
                  </View>
                ))}
              </View>
            </View>
          </>
        ) : (
          <Text style={styles.emptyText}>No trip details configured</Text>
        )}
      </View>

      {/* Location Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📍 {t('currentLocation')}</Text>
        {currentLocation ? (
          <>
            <Text style={styles.locationText}>
              {currentLocation.name || `${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}`}
            </Text>
            <View style={[styles.trackingBadge, {
              backgroundColor: isTracking ? 'rgba(16,185,129,0.12)' : 'rgba(100,116,139,0.12)',
            }]}>
              <View style={[styles.trackingDot, {
                backgroundColor: isTracking ? '#10b981' : '#64748b',
              }]} />
              <Text style={[styles.trackingText, {
                color: isTracking ? '#10b981' : '#64748b',
              }]}>
                {isTracking ? t('trackingOn') : t('trackingOff')}
              </Text>
            </View>
          </>
        ) : (
          <Text style={styles.emptyText}>Location not available</Text>
        )}
      </View>

      {/* Nearby Risk Zones */}
      {nearbyRiskZones.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>⚠️ Nearby Risk Zones</Text>
          {nearbyRiskZones.map((zone, i) => (
            <View key={i} style={styles.zoneItem}>
              <View style={[styles.riskDot, {
                backgroundColor: zone.riskLevel >= 7 ? '#ef4444' : zone.riskLevel >= 5 ? '#f59e0b' : '#3b82f6',
              }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.zoneName}>{zone.name}</Text>
                <Text style={styles.zoneDistance}>{zone.distance}m away • Risk: {zone.riskLevel}/10</Text>
              </View>
              {zone.isInside && (
                <View style={styles.insideBadge}>
                  <Text style={styles.insideText}>INSIDE</Text>
                </View>
              )}
            </View>
          ))}
        </View>
      )}

      {/* Tourist ID */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🆔 {t('touristId')}</Text>
        <View style={styles.idContainer}>
          <Text style={styles.idValue}>{user?.touristId || 'TH-XXXX-XXXX'}</Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0e1a' },
  content: { padding: 20, paddingTop: 60, paddingBottom: 100 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 },
  greeting: { fontSize: 14, color: '#94a3b8' },
  userName: { fontSize: 24, fontWeight: '800', color: '#f1f5f9', marginTop: 2 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  statusIcon: { fontSize: 14, marginRight: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },
  riskWarning: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(239,68,68,0.12)', borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', borderRadius: 12, padding: 14, marginBottom: 20, gap: 12 },
  riskWarningIcon: { fontSize: 24 },
  riskWarningTitle: { fontSize: 14, fontWeight: '700', color: '#ef4444', marginBottom: 2 },
  riskWarningText: { fontSize: 12, color: '#fca5a5' },
  scoreCard: { backgroundColor: 'rgba(17,24,39,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 24, marginBottom: 16 },
  scoreLabel: { fontSize: 13, color: '#94a3b8', fontWeight: '600', marginBottom: 8 },
  scoreRow: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 12 },
  scoreValue: { fontSize: 56, fontWeight: '900', letterSpacing: -2 },
  scoreUnit: { fontSize: 18, color: '#64748b', marginBottom: 10, marginLeft: 4 },
  scoreBar: { height: 6, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 3, overflow: 'hidden', marginBottom: 12 },
  scoreBarFill: { height: '100%', borderRadius: 3 },
  scoreHint: { fontSize: 13, color: '#94a3b8' },
  card: { backgroundColor: 'rgba(17,24,39,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 20, marginBottom: 16 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#f1f5f9', marginBottom: 16 },
  tripRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 12 },
  tripLabel: { fontSize: 13, color: '#64748b', width: 70 },
  tripValue: { fontSize: 14, color: '#f1f5f9', fontWeight: '500' },
  destRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  destBadge: { backgroundColor: 'rgba(99,102,241,0.12)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  destText: { color: '#6366f1', fontSize: 12, fontWeight: '600' },
  emptyText: { color: '#64748b', fontSize: 13 },
  locationText: { fontSize: 15, color: '#f1f5f9', fontWeight: '500', marginBottom: 10 },
  trackingBadge: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, gap: 6 },
  trackingDot: { width: 8, height: 8, borderRadius: 4 },
  trackingText: { fontSize: 12, fontWeight: '600' },
  zoneItem: { flexDirection: 'row', alignItems: 'center', padding: 10, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 10, marginBottom: 8, gap: 10 },
  riskDot: { width: 10, height: 10, borderRadius: 5 },
  zoneName: { fontSize: 13, color: '#f1f5f9', fontWeight: '600' },
  zoneDistance: { fontSize: 11, color: '#64748b', marginTop: 2 },
  insideBadge: { backgroundColor: 'rgba(239,68,68,0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  insideText: { fontSize: 10, fontWeight: '800', color: '#ef4444' },
  idContainer: { backgroundColor: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10, alignItems: 'center' },
  idValue: { fontSize: 18, fontWeight: '800', color: '#6366f1', letterSpacing: 2 },
});
