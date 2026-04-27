import { View, Text, StyleSheet, Dimensions, TouchableOpacity } from 'react-native';
import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from '../../contexts/LocationContext';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';

const { width } = Dimensions.get('window');

export default function MapScreen() {
  const { t } = useTranslation();
  const { riskZones, isTracking, toggleTracking, nearbyRiskZones } = useLocation();

  const [currentLocation, setCurrentLocation] = useState(null);

  // 🔥 GET REAL LOCATION
  useEffect(() => {
    const getLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;

        const loc = await Location.getCurrentPositionAsync({});
        setCurrentLocation({
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
        });
      } catch (err) {
        console.log("Location error:", err);
      }
    };

    getLocation();
  }, []);

  return (
    <View style={styles.container}>
      
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🗺️ {t('map')}</Text>
        <TouchableOpacity
          style={[styles.trackingBtn, { backgroundColor: isTracking ? 'rgba(16,185,129,0.15)' : 'rgba(255,255,255,0.06)' }]}
          onPress={toggleTracking}
        >
          <View style={[styles.trackDot, { backgroundColor: isTracking ? '#10b981' : '#64748b' }]} />
          <Text style={[styles.trackText, { color: isTracking ? '#10b981' : '#64748b' }]}>
            {isTracking ? t('trackingOn') : t('trackingOff')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* MAP */}
      <View style={styles.mapContainer}>
        {currentLocation ? (
          <MapView
            style={{ flex: 1 }}
            initialRegion={{
              latitude: currentLocation.lat,
              longitude: currentLocation.lng,
              latitudeDelta: 0.05,
              longitudeDelta: 0.05,
            }}
          >

            {/* USER LOCATION */}
            <Marker
              coordinate={{
                latitude: currentLocation.lat,
                longitude: currentLocation.lng,
              }}
              title="You"
              pinColor="blue"
            />

            {/* RISK ZONES */}
            {riskZones.map((zone, i) => (
              <Marker
                key={i}
                coordinate={{
                  latitude: zone.lat,
                  longitude: zone.lng,
                }}
                title={zone.name}
                pinColor="red"
              />
            ))}

          </MapView>
        ) : (
          <Text style={{ color: 'white', textAlign: 'center', marginTop: 20 }}>
            Loading location...
          </Text>
        )}
      </View>

      {/* LEGEND */}
      <View style={styles.legend}>
        <Text style={styles.legendTitle}>Legend</Text>
        <View style={styles.legendRow}>
          <View style={[styles.legendDot, { backgroundColor: '#3b82f6' }]} />
          <Text style={styles.legendText}>Your Location</Text>
        </View>
        <View style={styles.legendRow}>
          <View style={[styles.legendDot, { backgroundColor: '#ef4444' }]} />
          <Text style={styles.legendText}>Risk Zones</Text>
        </View>
      </View>

      {/* NEARBY ZONES */}
      {nearbyRiskZones.length > 0 && (
        <View style={styles.zonesCard}>
          <Text style={styles.zonesTitle}>⚠️ Nearby Zones</Text>
          {nearbyRiskZones.map((zone, i) => (
            <View key={i} style={styles.zoneRow}>
              <Text style={styles.zoneName}>{zone.name}</Text>
              <Text style={styles.zoneRisk}>Risk: {zone.riskLevel}/10</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0e1a' },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 60,
  },

  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#f1f5f9',
  },

  trackingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },

  trackDot: { width: 8, height: 8, borderRadius: 4 },

  trackText: { fontSize: 12, fontWeight: '600' },

  mapContainer: {
    margin: 20,
    marginTop: 0,
    height: 420,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },

  legend: {
    marginHorizontal: 20,
    backgroundColor: 'rgba(17,24,39,0.8)',
    borderRadius: 12,
    padding: 14,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },

  legendTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748b',
    textTransform: 'uppercase',
  },

  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  legendText: {
    fontSize: 12,
    color: '#94a3b8',
  },

  zonesCard: {
    margin: 20,
    marginTop: 12,
    backgroundColor: 'rgba(17,24,39,0.8)',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },

  zonesTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#f1f5f9',
    marginBottom: 10,
  },

  zoneRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },

  zoneName: {
    fontSize: 13,
    color: '#f1f5f9',
  },

  zoneRisk: {
    fontSize: 12,
    color: '#f59e0b',
    fontWeight: '600',
  },
});