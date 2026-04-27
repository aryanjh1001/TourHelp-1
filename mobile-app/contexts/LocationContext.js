import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { Alert, Platform } from 'react-native';
import { useAuth } from './AuthContext';

const LocationContext = createContext(null);

// Demo locations for simulation
const DEMO_LOCATIONS = [
  { lat: 28.6139, lng: 77.2090, name: 'New Delhi' },
  { lat: 27.1751, lng: 78.0421, name: 'Agra' },
  { lat: 26.9124, lng: 75.7873, name: 'Jaipur' },
];

const RISK_ZONES = [
  { name: 'Old Delhi Chandni Chowk', lat: 28.6507, lng: 77.2334, radius: 800, riskLevel: 6 },
  { name: 'Jaipur Night Zone', lat: 26.9239, lng: 75.8267, radius: 500, riskLevel: 7 },
  { name: 'Goa Anjuna Beach', lat: 15.5739, lng: 73.7413, radius: 600, riskLevel: 5 },
  { name: 'Mumbai Dharavi', lat: 19.0430, lng: 72.8567, radius: 1000, riskLevel: 8 },
  { name: 'Varanasi Ghats', lat: 25.3176, lng: 83.0068, radius: 400, riskLevel: 6 },
  { name: 'Manali Rohtang Pass', lat: 32.3716, lng: 77.2480, radius: 2000, riskLevel: 9 },
];

export function LocationProvider({ children }) {
  const { user, IS_DEMO_MODE } = useAuth();
  const [currentLocation, setCurrentLocation] = useState(DEMO_LOCATIONS[0]);
  const [isTracking, setIsTracking] = useState(false);
  const [locationPermission, setLocationPermission] = useState(false);
  const [nearbyRiskZones, setNearbyRiskZones] = useState([]);
  const [inRiskZone, setInRiskZone] = useState(false);
  const watchRef = useRef(null);

  useEffect(() => {
    requestPermission();
    return () => stopTracking();
  }, []);

  useEffect(() => {
    if (currentLocation) {
      checkRiskZones(currentLocation);
    }
  }, [currentLocation]);

  const requestPermission = async () => {
    if (IS_DEMO_MODE) {
      setLocationPermission(true);
      return true;
    }

    try {
      const Location = require('expo-location');
      const { status } = await Location.requestForegroundPermissionsAsync();
      const granted = status === 'granted';
      setLocationPermission(granted);
      if (granted) {
        getCurrentLocation();
      }
      return granted;
    } catch (e) {
      console.log('Location permission error:', e);
      setLocationPermission(true); // Demo fallback
      return true;
    }
  };

  const getCurrentLocation = async () => {
    if (IS_DEMO_MODE) {
      // Simulate with slight variation
      const base = DEMO_LOCATIONS[0];
      const loc = {
        lat: base.lat + (Math.random() - 0.5) * 0.01,
        lng: base.lng + (Math.random() - 0.5) * 0.01,
        name: base.name,
      };
      setCurrentLocation(loc);
      return loc;
    }

    try {
      const Location = require('expo-location');
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const loc = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };
      setCurrentLocation(loc);
      return loc;
    } catch (e) {
      console.log('Get location error:', e);
      return currentLocation;
    }
  };

  const startTracking = async () => {
    setIsTracking(true);

    if (IS_DEMO_MODE) {
      // Simulate movement
      let idx = 0;
      watchRef.current = setInterval(() => {
        const base = DEMO_LOCATIONS[idx % DEMO_LOCATIONS.length];
        const loc = {
          lat: base.lat + (Math.random() - 0.5) * 0.005,
          lng: base.lng + (Math.random() - 0.5) * 0.005,
          name: base.name,
        };
        setCurrentLocation(loc);
        idx++;
      }, 10000);
      return;
    }

    try {
      const Location = require('expo-location');
      watchRef.current = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000 },
        (position) => {
          const loc = {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          };
          setCurrentLocation(loc);
        }
      );
    } catch (e) {
      console.log('Watch location error:', e);
    }
  };

  const stopTracking = () => {
    setIsTracking(false);
    if (watchRef.current) {
      if (IS_DEMO_MODE) {
        clearInterval(watchRef.current);
      } else {
        watchRef.current.remove?.();
      }
      watchRef.current = null;
    }
  };

  const toggleTracking = () => {
    if (isTracking) {
      stopTracking();
    } else {
      startTracking();
    }
  };

  const checkRiskZones = (location) => {
    const nearby = RISK_ZONES.filter((zone) => {
      const dist = haversineDistance(location.lat, location.lng, zone.lat, zone.lng);
      return dist * 1000 <= zone.radius * 2; // Show zones within 2x radius
    }).map((zone) => ({
      ...zone,
      distance: Math.round(haversineDistance(location.lat, location.lng, zone.lat, zone.lng) * 1000),
      isInside: haversineDistance(location.lat, location.lng, zone.lat, zone.lng) * 1000 <= zone.radius,
    }));

    setNearbyRiskZones(nearby);

    const isInZone = nearby.some(z => z.isInside);
    if (isInZone && !inRiskZone) {
      const zone = nearby.find(z => z.isInside);
      Alert.alert(
        '⚠️ Risk Zone Alert',
        `You have entered: ${zone.name}\nRisk Level: ${zone.riskLevel}/10\nStay alert and be cautious.`,
        [{ text: 'I Understand', style: 'cancel' }]
      );
    }
    setInRiskZone(isInZone);
  };

  const haversineDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  return (
    <LocationContext.Provider
      value={{
        currentLocation,
        isTracking,
        locationPermission,
        nearbyRiskZones,
        inRiskZone,
        riskZones: RISK_ZONES,
        getCurrentLocation,
        startTracking,
        stopTracking,
        toggleTracking,
        requestPermission,
      }}
    >
      {children}
    </LocationContext.Provider>
  );
}

export const useLocation = () => {
  const context = useContext(LocationContext);
  if (!context) throw new Error('useLocation must be used within LocationProvider');
  return context;
};
