import { useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { GOOGLE_MAPS_API_KEY } from '../config/firebase';
import { GoogleMap, useJsApiLoader, Marker, Circle } from '@react-google-maps/api';

export default function TouristMap({ tourists, riskZones, fullSize = false }) {
  const { t } = useTranslation();
  const mapHeight = fullSize ? '600px' : '450px';
  const mapRef = useRef(null);
  const [adminLocation, setAdminLocation] = useState(null);
  const hasFittedOnce = useRef(false);

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: GOOGLE_MAPS_API_KEY
  });

  // Get admin's own live GPS (just like TouristDashboard does)
  useEffect(() => {
    if (!('geolocation' in navigator)) return;
    
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        setAdminLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude
        });
      },
      (err) => console.warn('Admin geo error:', err.message),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, []);

  // Determine the best map center
  const getCenter = () => {
    // Priority 1: First tourist with a live location
    const validTourist = tourists.find(t => t.currentLocation);
    if (validTourist) return validTourist.currentLocation;
    
    // Priority 2: Admin's own GPS
    if (adminLocation) return adminLocation;
    
    // Priority 3: India center
    return { lat: 20.5937, lng: 78.9629 };
  };

  const getZoom = () => {
    const validTourists = tourists.filter(t => t.currentLocation);
    if (validTourists.length > 0 || adminLocation) return 13;
    return 5;
  };

  const handleOnLoad = useCallback((map) => {
    mapRef.current = map;
    fitMapToBounds(map);
  }, []);

  const fitMapToBounds = (map) => {
    if (!map) return;
    
    const validTourists = tourists.filter(t => t.currentLocation);
    
    // If we have tourists with locations, fit to them
    if (validTourists.length > 0) {
      const bounds = new window.google.maps.LatLngBounds();
      
      validTourists.forEach(t => bounds.extend(t.currentLocation));
      
      // Only include NEARBY risk zones (not all zones across India)
      const firstLoc = validTourists[0].currentLocation;
      riskZones.forEach(z => {
        if (z.center) {
          // Only add risk zone to bounds if it's within 50km of a tourist
          const dlat = Math.abs(firstLoc.lat - z.center.lat);
          const dlng = Math.abs(firstLoc.lng - z.center.lng);
          if (dlat < 0.5 && dlng < 0.5) { // ~50km
            bounds.extend(z.center);
          }
        }
      });
      
      map.fitBounds(bounds);
      const listener = window.google.maps.event.addListener(map, 'idle', () => {
        if (map.getZoom() > 15) map.setZoom(15);
        if (map.getZoom() < 10) map.setZoom(12);
        window.google.maps.event.removeListener(listener);
      });
    }
    // If no tourists but we have admin GPS, center on admin
    else if (adminLocation) {
      map.setCenter(adminLocation);
      map.setZoom(13);
    }
  };

  // Re-fit when tourist data or admin location first becomes available
  useEffect(() => {
    if (!mapRef.current || !isLoaded) return;
    
    const validTourists = tourists.filter(t => t.currentLocation);
    if (validTourists.length > 0 && !hasFittedOnce.current) {
      hasFittedOnce.current = true;
      fitMapToBounds(mapRef.current);
    } else if (adminLocation && !hasFittedOnce.current) {
      hasFittedOnce.current = true;
      mapRef.current.setCenter(adminLocation);
      mapRef.current.setZoom(13);
    }
  }, [tourists, adminLocation, isLoaded]);

  return (
    <div className="map-container" style={{ height: mapHeight, position: 'relative', borderRadius: '12px', overflow: 'hidden' }}>
      {isLoaded ? (
        <GoogleMap
          mapContainerStyle={{ width: '100%', height: '100%' }}
          center={getCenter()}
          zoom={getZoom()}
          onLoad={handleOnLoad}
          options={{ disableDefaultUI: true, zoomControl: true }}
        >
          {/* Tourist markers */}
          {tourists.filter(t => t.currentLocation).map(tourist => {
            let iconColor = 'http://maps.google.com/mapfiles/ms/icons/green-dot.png';
            if (tourist.status === 'emergency') iconColor = 'http://maps.google.com/mapfiles/ms/icons/red-dot.png';
            else if (tourist.status === 'at_risk') iconColor = 'http://maps.google.com/mapfiles/ms/icons/orange-dot.png';
            
            return (
              <Marker
                key={tourist.id}
                position={tourist.currentLocation}
                title={`${tourist.name} (${tourist.status || 'safe'})`}
                icon={{ url: iconColor }}
              />
            );
          })}
          
          {/* Risk zone circles */}
          {riskZones.map(zone => zone.center && (
            <Circle
              key={zone.id}
              center={zone.center}
              radius={zone.radius || 1000}
              options={{
                fillColor: zone.riskLevel >= 8 ? '#ef4444' : zone.riskLevel >= 6 ? '#f59e0b' : '#3b82f6',
                fillOpacity: 0.3,
                strokeColor: zone.riskLevel >= 8 ? '#ef4444' : zone.riskLevel >= 6 ? '#f59e0b' : '#3b82f6',
                strokeOpacity: 0.8,
                strokeWeight: 2,
              }}
            />
          ))}

          {/* Admin's own location marker (blue) */}
          {adminLocation && (
            <Marker
              position={adminLocation}
              title="Your Location (Admin)"
              icon={{ url: 'http://maps.google.com/mapfiles/ms/icons/blue-dot.png' }}
            />
          )}
        </GoogleMap>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', background: 'var(--color-bg-glass)' }}>
          Loading Map...
        </div>
      )}

      {/* Legend */}
      <div style={{
        position: 'absolute',
        top: '12px',
        right: '12px',
        background: 'rgba(0,0,0,0.6)',
        backdropFilter: 'blur(8px)',
        borderRadius: '8px',
        padding: '10px 14px',
        fontSize: '11px',
        zIndex: 5,
        color: 'white'
      }}>
        <div style={{ fontWeight: 700, marginBottom: '6px', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
          Legend
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#3b82f6', display: 'inline-block' }} />
          You (Admin)
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
          {t('safe') || 'Safe'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f59e0b', display: 'inline-block' }} />
          {t('atRisk') || 'At Risk'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ef4444', display: 'inline-block' }} />
          {t('emergency') || 'Emergency'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'rgba(239,68,68,0.3)', display: 'inline-block' }} />
          Risk Zones
        </div>
      </div>
    </div>
  );
}
