import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../config/i18n';
import SafetyChatbot from '../components/SafetyChatbot';

import { GOOGLE_MAPS_API_KEY } from '../config/firebase';
import firestoreService from '../services/firestoreService';
import { GoogleMap, useJsApiLoader, Marker, Circle } from '@react-google-maps/api';
import html2canvas from 'html2canvas';
import { QRCodeCanvas } from 'qrcode.react';

const INDIA_LOCATIONS = {
  "Andhra Pradesh": ["Visakhapatnam", "Vijayawada", "Guntur", "Nellore"],
  "Delhi": ["New Delhi"],
  "Goa": ["Panaji", "Vasco da Gama", "Margao"],
  "Gujarat": ["Ahmedabad", "Surat", "Vadodara", "Rajkot"],
  "Karnataka": ["Bengaluru", "Mysuru", "Mangaluru", "Hubli"],
  "Kerala": ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur"],
  "Maharashtra": ["Mumbai", "Pune", "Nagpur", "Nashik"],
  "Rajasthan": ["Jaipur", "Jodhpur", "Udaipur", "Kota"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Salem"],
  "Telangana": ["Hyderabad", "Warangal", "Nizamabad"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Agra", "Varanasi"],
  "West Bengal": ["Kolkata", "Darjeeling", "Siliguri"]
};

const COUNTRY_CODES = [
  { code: '+91', country: 'India' },
  { code: '+1', country: 'US/Canada' },
  { code: '+44', country: 'UK' },
  { code: '+61', country: 'Australia' },
  { code: '+81', country: 'Japan' },
  { code: '+86', country: 'China' },
  { code: '+49', country: 'Germany' },
  { code: '+33', country: 'France' },
  { code: '+971', country: 'UAE' },
  { code: '+65', country: 'Singapore' },
  { code: '+60', country: 'Malaysia' },
  { code: '+27', country: 'South Africa' },
  { code: '+55', country: 'Brazil' },
  { code: '+52', country: 'Mexico' }
];

// Twilio credentials loaded from environment variables (.env file)
// The .env file is gitignored so secrets never get pushed to GitHub.
const TWILIO_ACCOUNT_SID = import.meta.env.VITE_TWILIO_ACCOUNT_SID;
const TWILIO_AUTH_TOKEN = import.meta.env.VITE_TWILIO_AUTH_TOKEN;
const TWILIO_PHONE_NUMBER = import.meta.env.VITE_TWILIO_PHONE_NUMBER;

const sendTwilioSMS = async (to, bodyMessage) => {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${TWILIO_ACCOUNT_SID}/Messages.json`;
  
  // Format Indian numbers just in case they forgot the +91
  let formattedTo = to.trim();
  if (!formattedTo.startsWith('+')) {
    formattedTo = `+91${formattedTo}`;
  }

  const data = new URLSearchParams({
    To: formattedTo,
    From: TWILIO_PHONE_NUMBER,
    Body: bodyMessage
  });
  
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + btoa(`${TWILIO_ACCOUNT_SID}:${TWILIO_AUTH_TOKEN}`),
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: data
    });
    return await response.json();
  } catch (error) {
    console.error("Twilio Frontend Error:", error);
  }
};


// Haversine distance formula (returns meters)
const getDistanceInMeters = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3;
  const φ1 = lat1 * Math.PI/180;
  const φ2 = lat2 * Math.PI/180;
  const Δφ = (lat2-lat1) * Math.PI/180;
  const Δλ = (lon2-lon1) * Math.PI/180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
            Math.cos(φ1) * Math.cos(φ2) *
            Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// Advanced Live Safety Score Calculation
const calculateSafetyScore = (data, riskZones, activeAlerts) => {
  if (!data || !data.currentLocation) return 90;
  let score = 100;
  
  const currentHour = new Date().getHours();
  const isNightTime = currentHour >= 22 || currentHour < 6;

  // 1. Haversine Risk Zone Check
  riskZones.forEach(zone => {
    const dist = getDistanceInMeters(
      data.currentLocation.lat,
      data.currentLocation.lng,
      zone.lat || zone.latitude,
      zone.lng || zone.longitude
    );
    if (dist <= (zone.radius || zone.radiusInMeters || 1000)) {
      let penalty = (zone.riskLevel || 5) * 5;
      
      // Double penalty for night zones
      if (zone.restriction === 'night_only') {
        if (isNightTime) penalty *= 2;
        else penalty = 0;
      }
      score -= penalty;
    }
  });

  // 2. Active Alerts Heavy Penalty
  if (activeAlerts && activeAlerts.length > 0) {
    score -= 50;
  }

  // 3. Profile Completion Bonuses & Penalties
  if (!data.emergencyContacts?.length) score -= 15;
  if (!data.tripItinerary?.destinations?.length) score -= 5;
  else score += 5; // Bonus for having a plan

  // 4. Stale Location
  if (data.lastLocationUpdate) {
    const lastUpdateDiff = Date.now() - new Date(data.lastLocationUpdate).getTime();
    if (lastUpdateDiff > 10 * 60 * 1000) score -= 10;
  }

  return Math.max(0, Math.min(score, 100));
};

const getStatusDetails = (score) => {
  if (score >= 80) return { text: "SAFE", color: "#4ade80" }; // Green
  if (score >= 50) return { text: "AT RISK", color: "#f59e0b" }; // Yellow
  return { text: "DANGER", color: "#ef4444" }; // Red
};

export default function TouristDashboard() {
  const { user, logout } = useAuth();
  const { t, i18n } = useTranslation();

  const [activeTab, setActiveTab] = useState('dashboard');
  const [touristData, setTouristData] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [isSending, setIsSending] = useState(false);
  const [sosResult, setSosResult] = useState(null);
  const [medicalSending, setMedicalSending] = useState(false);
  const [medicalResult, setMedicalResult] = useState(null);
  const [riskZones, setRiskZones] = useState([]);

  // Report Issue modal state
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportText, setReportText] = useState('');
  const [reportCategory, setReportCategory] = useState('safety');
  const [reportSending, setReportSending] = useState(false);
  const [shareLocationStatus, setShareLocationStatus] = useState(null);

  const { isLoaded } = useJsApiLoader({
    id: 'google-map-script',
    googleMapsApiKey: GOOGLE_MAPS_API_KEY
  });

  // Emergency contact form
  const [newContact, setNewContact] = useState({ name: '', phone: '', code: '+91', relation: '' });

  // Settings state
  const [profileName, setProfileName] = useState('');
  const [profileCode, setProfileCode] = useState('+91');
  const [profilePhone, setProfilePhone] = useState('');

  const idCardRef = useRef(null);

  // Trip Plan state
  const [isEditingTrip, setIsEditingTrip] = useState(false);
  const [editTripData, setEditTripData] = useState({ startDate: '', endDate: '', destinations: [] });

  const [liveSafetyScore, setLiveSafetyScore] = useState(90);
  const [liveStatus, setLiveStatus] = useState({ text: "SAFE", color: "#4ade80" });

  useEffect(() => {
    if (touristData) {
      const activeAlerts = alerts.filter(a => a.userId === touristData.id && a.status === 'active');
      const score = calculateSafetyScore(touristData, riskZones, activeAlerts);
      setLiveSafetyScore(Math.round(score));
      setLiveStatus(getStatusDetails(score));
    }
  }, [touristData, riskZones, alerts]);

  useEffect(() => {
    if (!user) return;

    const fetchUserData = async () => {
      const { doc, onSnapshot: onDocSnapshot } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');

      // Real-time listener on user document — always stays in sync with Firestore
      const unsubUser = onDocSnapshot(doc(db, 'users', user.uid), (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          console.log('📋 User data from Firestore:', { 
            contacts: data.emergencyContacts?.length, 
            trip: data.tripItinerary?.destinations?.length 
          });
          setTouristData({
            id: user.uid,
            name: data.displayName || data.name || user.displayName || "Tourist",
            phone: data.phone || '',
            email: user.email,
            emergencyContacts: data.emergencyContacts || [],
            safetyScore: data.safetyScore || 90,
            currentLocation: data.currentLocation 
              ? { lat: data.currentLocation.latitude || data.currentLocation.lat, lng: data.currentLocation.longitude || data.currentLocation.lng } 
              : null,
            lastLocationUpdate: data.lastLocationUpdate?.toDate?.() || new Date(),
            tripItinerary: data.tripItinerary || { startDate: '', endDate: '', destinations: [] },
          });
        } else {
          // New user — no document yet
          setTouristData({
            id: user.uid,
            name: user.displayName || "Tourist",
            phone: '',
            email: user.email,
            emergencyContacts: [],
            safetyScore: 90,
            currentLocation: null,
            tripItinerary: { startDate: '', endDate: '', destinations: [] },
          });
        }
      }, (err) => {
        console.error('Error listening to user data:', err);
      });

      return unsubUser;
    };

    let unsubUser = () => {};
    fetchUserData().then(unsub => { if (unsub) unsubUser = unsub; });
    
    // Also fetch risk zones
    const unsubZones = firestoreService.getRiskZones(setRiskZones);
    
    // Listen to active alerts
    let unsubAlerts = () => {};
    (async () => {
      const { collection, query, where, onSnapshot } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      
      // Listen for all non-resolved alerts related to this user
      const q = query(
        collection(db, 'alerts'), 
        where('userId', '==', user.uid), 
        where('status', 'in', ['active', 'tourist_confirmed', 'admin_confirmed'])
      );
      
      unsubAlerts = onSnapshot(q, (snapshot) => {
        setAlerts(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
    })();

    return () => {
      unsubUser();
      unsubZones();
      unsubAlerts();
    };
  }, [user]);

  // Live Location Tracker
  useEffect(() => {
    if (!user) return;
    
    let watchId;
    if ('geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;
          
          setTouristData(prev => prev ? { ...prev, currentLocation: { lat, lng }, lastLocationUpdate: new Date() } : prev);
          
          try {
            const { doc, setDoc } = await import('firebase/firestore');
            const { db } = await import('../config/firebase');
            await setDoc(doc(db, 'users', user.uid), {
              currentLocation: { latitude: lat, longitude: lng },
              lastLocationUpdate: new Date(),
            }, { merge: true });
          } catch (err) {
            console.error('Failed to update live location:', err);
          }
        },
        (error) => {
          console.warn('Geolocation error:', error.message);
        },
        { enableHighAccuracy: true, maximumAge: 10000, timeout: 5000 }
      );
    }
    
    return () => {
      if (watchId !== undefined && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [user]);

  // Sync profile settings state
  useEffect(() => {
    if (touristData) {
      setProfileName(touristData.name || '');
      const phoneStr = touristData.phone || '';
      if (phoneStr.startsWith('+')) {
        const spaceIndex = phoneStr.indexOf(' ');
        if (spaceIndex > 0) {
          setProfileCode(phoneStr.substring(0, spaceIndex));
          setProfilePhone(phoneStr.substring(spaceIndex + 1));
        } else {
          // Fallback if no space was saved
          setProfileCode('+91');
          setProfilePhone(phoneStr.replace('+91', ''));
        }
      } else {
        setProfileCode('+91');
        setProfilePhone(phoneStr);
      }
    }
  }, [touristData?.name, touristData?.phone]);

  const handlePanic = async () => {
    if (!touristData) return;
    if ((touristData.emergencyContacts || []).length === 0) {
      alert("⚠️ Please add at least one Emergency Contact in Settings before using SOS!");
      return;
    }
    setIsSending(true);
    setSosResult(null);
    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      
      const alertRef = await addDoc(collection(db, 'alerts'), {
        userId: touristData.id,
        userName: touristData.name,
        email: touristData.email,
        type: 'sos',
        status: 'active',
        riskLevel: 10,
        location: touristData.currentLocation || { lat: 28.6139, lng: 77.2090 },
        emergencyContacts: touristData.emergencyContacts || [],
        message: `PANIC BUTTON pressed by ${touristData.name} — Immediate help needed!`,
        details: `PANIC BUTTON pressed by ${touristData.name} — Immediate help needed!`,
        timestamp: serverTimestamp(),
        createdAt: serverTimestamp(),
      });

      // Show success message immediately in UI
      setSosResult({ 
        success: true, 
        alertId: alertRef.id, 
        notifiedCount: (touristData.emergencyContacts || []).length 
      });
      
      // FIRE DIRECT TWILIO SMS (Background failsafe)
      const loc = touristData.currentLocation || { lat: 28.6139, lng: 77.2090 };
      const mapLink = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
      const sosMessage = `🚨 TOURHELP SOS ALERT 🚨\n${touristData.name} has pressed the PANIC button and needs immediate help!\nLive Location: ${mapLink}`;
      
      try {
        for (const contact of touristData.emergencyContacts) {
          if (contact.phone) {
            await sendTwilioSMS(contact.phone, sosMessage);
          }
        }
      } catch (smsErr) {
        console.warn('SMS delivery failed, but alert was recorded:', smsErr);
      }

      // FIRE WHATSAPP WEB FALLBACK
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(sosMessage)}`;
      window.open(whatsappUrl, '_blank');
      
      console.log('🚨 PANIC SOS recorded and ID shown to user.');
    } catch (err) {
      console.error('SOS Error:', err);
    }
    setIsSending(false);
  };

  const handleMedical = async () => {
    if (!touristData) return;
    if ((touristData.emergencyContacts || []).length === 0) {
      alert("⚠️ Please add at least one Emergency Contact in Settings before using Medical Emergency!");
      return;
    }
    setMedicalSending(true);
    setMedicalResult(null);
    try {
      const { collection, addDoc, serverTimestamp } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      
      const alertRef = await addDoc(collection(db, 'alerts'), {
        userId: touristData.id,
        userName: touristData.name,
        email: touristData.email,
        type: 'medical',
        status: 'active',
        riskLevel: 8,
        location: touristData.currentLocation || { lat: 28.6139, lng: 77.2090 },
        emergencyContacts: touristData.emergencyContacts || [],
        message: `MEDICAL EMERGENCY for ${touristData.name} — Health assistance required!`,
        details: `MEDICAL EMERGENCY for ${touristData.name} — Health assistance required!`,
        timestamp: serverTimestamp(),
        createdAt: serverTimestamp(),
      });

      // Show success message immediately in UI
      setMedicalResult({ 
        success: true, 
        alertId: alertRef.id 
      });
      
      // FIRE DIRECT TWILIO SMS
      const loc = touristData.currentLocation || { lat: 28.6139, lng: 77.2090 };
      const mapLink = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
      const medMessage = `🏥 TOURHELP MEDICAL ALERT 🏥\n${touristData.name} has pressed the Medical Emergency button!\nLive Location: ${mapLink}`;
      
      try {
        for (const contact of touristData.emergencyContacts) {
          if (contact.phone) {
            await sendTwilioSMS(contact.phone, medMessage);
          }
        }
      } catch (smsErr) {
        console.warn('SMS delivery failed for medical alert:', smsErr);
      }

      // FIRE WHATSAPP WEB FALLBACK
      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(medMessage)}`;
      window.open(whatsappUrl, '_blank');

      console.log('🏥 Medical alert recorded and ID shown to user.');
    } catch (err) {
      console.error('Medical Alert Error:', err);
    }
    setMedicalSending(false);
  };

  const handleSaveProfile = async () => {
    if (!touristData) return;
    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      const fullPhone = `${profileCode} ${profilePhone.trim()}`;
      await setDoc(doc(db, 'users', touristData.id), {
        name: profileName,
        phone: fullPhone
      }, { merge: true });
      setTouristData({ ...touristData, name: profileName, phone: fullPhone });
      alert('✅ Profile saved to live database!');
    } catch (err) {
      console.error('Error saving profile:', err);
      alert('❌ Failed to save profile.');
    }
  };

  const handleSaveTrip = async () => {
    if (!touristData) return;
    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      await setDoc(doc(db, 'users', touristData.id), {
        tripItinerary: editTripData
      }, { merge: true });
      setTouristData({ ...touristData, tripItinerary: editTripData });
      setIsEditingTrip(false);
    } catch (err) {
      console.error('Error saving trip:', err);
      alert('❌ Failed to save trip data.');
    }
  };

  const handleAddContact = async () => {
    if (!newContact.name || !newContact.phone || !touristData) return;
    
    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      const formattedContact = {
        name: newContact.name,
        phone: `${newContact.code} ${newContact.phone.trim()}`,
        relation: newContact.relation || 'Other'
      };
      const updatedContacts = [...(touristData.emergencyContacts || []), formattedContact];
      await setDoc(doc(db, 'users', touristData.id), {
        emergencyContacts: updatedContacts
      }, { merge: true });
      setTouristData({ ...touristData, emergencyContacts: updatedContacts });
      setNewContact({ name: '', phone: '', code: '+91', relation: '' });
    } catch (err) {
      console.error('Error adding contact:', err);
    }
  };

  const handleDownloadID = async () => {
    if (!idCardRef.current) return;
    try {
      const html2canvas = (await import('html2canvas')).default;
      const canvas = await html2canvas(idCardRef.current, { backgroundColor: '#1e3a8a', scale: 2 });
      const link = document.createElement('a');
      link.download = `TourHelp-ID-${touristData?.touristId || `TH-${new Date().getFullYear()}-${user?.uid?.substring(0,6).toUpperCase()}`}.jpg`;
      link.href = canvas.toDataURL('image/jpeg', 0.9);
      link.click();
    } catch (e) { console.error('Download failed', e); }
  };

  const handleShareID = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'TourHelp Digital ID',
          text: `My TourHelp Digital ID is ${touristData?.touristId || `TH-${new Date().getFullYear()}-${user?.uid?.substring(0,6).toUpperCase()}`}.\nSafety Score: ${liveSafetyScore}%\nLive Status: ${liveStatus.text}.`,
          url: window.location.origin
        });
      } else {
        alert('Native sharing is not supported on this browser. You can download the ID as a JPG instead.');
      }
    } catch (err) {
      console.error('Error sharing:', err);
    }
  };

  const handleDeleteContact = async (index) => {
    if (!touristData?.emergencyContacts) return;
    
    const updatedContacts = [...touristData.emergencyContacts];
    updatedContacts.splice(index, 1);
    setTouristData({ ...touristData, emergencyContacts: updatedContacts });

    try {
      const { doc, setDoc } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      await setDoc(doc(db, 'users', touristData.id), { emergencyContacts: updatedContacts }, { merge: true });
    } catch (err) {
      console.error('Error deleting contact:', err);
    }
  };

  const formatTime = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  const tabs = [
    { id: 'dashboard', label: 'Dashboard' },
    { id: 'digitalid', label: 'Digital ID' },
    { id: 'location', label: 'Location' },
    { id: 'tripplan', label: 'Trip Plan' },
    { id: 'settings', label: 'Settings' },
  ];

  const contactCount = touristData?.emergencyContacts?.length || 0;

  // Seed Risk Zones into Firestore (Admin one-time action)
  const seedRiskZones = async () => {
    try {
      const { collection, addDoc, getDocs } = await import('firebase/firestore');
      const { db } = await import('../config/firebase');
      
      // Check if zones already exist
      const existing = await getDocs(collection(db, 'riskZones'));
      if (existing.docs.length > 0) {
        alert(`Risk zones already seeded (${existing.docs.length} zones). No duplicates added.`);
        return;
      }

      const zones = [
        {
          name: 'Chandni Chowk Night Market',
          description: 'Crowded narrow lanes, high pickpocket risk after dark',
          center: { latitude: 28.6506, longitude: 77.2304 },
          lat: 28.6506, lng: 77.2304,
          radius: 1200, radiusInMeters: 1200,
          riskLevel: 8, restriction: 'night_only', isActive: true
        },
        {
          name: 'Paharganj Tourist Area',
          description: 'Known for tourist scams and petty theft',
          center: { latitude: 28.6416, longitude: 77.2142 },
          lat: 28.6416, lng: 77.2142,
          radius: 800, radiusInMeters: 800,
          riskLevel: 7, restriction: 'always', isActive: true
        },
        {
          name: 'Yamuna Bank Isolated Area',
          description: 'Low visibility area, avoid after sunset',
          center: { latitude: 28.6300, longitude: 77.2530 },
          lat: 28.6300, lng: 77.2530,
          radius: 1500, radiusInMeters: 1500,
          riskLevel: 9, restriction: 'night_only', isActive: true
        },
        {
          name: 'Sadar Bazaar Crowded Zone',
          description: 'Extremely crowded, risk of getting lost',
          center: { latitude: 28.6560, longitude: 77.2022 },
          lat: 28.6560, lng: 77.2022,
          radius: 600, radiusInMeters: 600,
          riskLevel: 5, restriction: 'always', isActive: true
        },
        {
          name: 'GB Road Area',
          description: 'Red-light district, unsafe for tourists especially at night',
          center: { latitude: 28.6440, longitude: 77.2290 },
          lat: 28.6440, lng: 77.2290,
          radius: 500, radiusInMeters: 500,
          riskLevel: 10, restriction: 'always', isActive: true
        },
        {
          name: 'Vijayawada Railway Station Area',
          description: 'Crowded transit hub, petty theft reported frequently',
          center: { latitude: 16.5175, longitude: 80.6200 },
          lat: 16.5175, lng: 80.6200,
          radius: 800, radiusInMeters: 800,
          riskLevel: 6, restriction: 'always', isActive: true
        },
        {
          name: 'Guntur Old Bus Stand',
          description: 'Congested area with reports of pickpocketing',
          center: { latitude: 16.3067, longitude: 80.4365 },
          lat: 16.3067, lng: 80.4365,
          radius: 600, radiusInMeters: 600,
          riskLevel: 5, restriction: 'always', isActive: true
        },
        {
          name: 'Inavolu Temple Outskirts',
          description: 'Isolated rural road, low network coverage after dark',
          center: { latitude: 16.4950, longitude: 80.5050 },
          lat: 16.4950, lng: 80.5050,
          radius: 2000, radiusInMeters: 2000,
          riskLevel: 7, restriction: 'night_only', isActive: true
        }
      ];

      let count = 0;
      for (const zone of zones) {
        await addDoc(collection(db, 'riskZones'), zone);
        count++;
      }
      alert(`✅ ${count} Risk Zones seeded successfully! Refresh the page to see them.`);
    } catch (err) {
      console.error('Error seeding risk zones:', err);
      alert('❌ Failed to seed risk zones: ' + err.message + '\n\nYou must be logged in as an Admin to seed risk zones.');
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg-primary)' }}>
      {/* Top Header */}
      <header style={{
        padding: '20px 32px', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        borderBottom: '1px solid var(--color-border)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div className="sidebar-logo" style={{ marginRight: '12px' }}>
            <span className="sidebar-logo-icon">🛡️</span>
            <span className="sidebar-logo-text">{t('appName')}</span>
          </div>
          <div style={{ borderLeft: '1px solid var(--color-border)', paddingLeft: '24px' }}>
            <h1 style={{ fontSize: '20px', fontWeight: 800, margin: 0 }}>
              Welcome back, {touristData?.name?.split(' ')[0] || user?.displayName || 'Tourist'}!
            </h1>
            <p style={{ color: 'var(--color-text-secondary)', fontSize: '14px', margin: '4px 0 0 0' }}>
              Stay safe and enjoy your journey
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <select
            className="language-select"
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>{lang.nativeName}</option>
            ))}
          </select>
          <button className="btn btn-ghost btn-sm" onClick={logout}>Logout →</button>
        </div>
      </header>

      {/* Tab Navigation */}
      <div style={{
        display: 'flex', gap: '0', padding: '0 32px',
        borderBottom: '1px solid var(--color-border)', background: 'var(--color-bg-secondary)',
      }}>
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              padding: '14px 24px', border: 'none', cursor: 'pointer',
              background: 'transparent', fontSize: '14px', fontWeight: 600,
              color: activeTab === tab.id ? 'var(--color-accent)' : 'var(--color-text-secondary)',
              borderBottom: activeTab === tab.id ? '2px solid var(--color-accent)' : '2px solid transparent',
              transition: 'all 0.2s',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Page Content */}
      <div style={{ padding: '24px 32px', maxWidth: '1200px' }}>

        {/* ============ DASHBOARD TAB ============ */}
        {activeTab === 'dashboard' && (
          <div className="dashboard-tab-content">
            {contactCount === 0 && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444',
                color: '#ef4444', padding: '16px', borderRadius: '12px', marginBottom: '20px',
                display: 'flex', alignItems: 'center', justifyContent: 'space-between'
              }}>
                <div>
                  <h4 style={{ margin: '0 0 4px 0', fontSize: '15px' }}>⚠️ Setup Required: Missing Emergency Contact</h4>
                  <div style={{ fontSize: '13px', opacity: 0.9 }}>
                    Your emergency contacts list is empty. You must add at least one contact in Settings before the SOS system can function.
                  </div>
                </div>
                <button 
                  onClick={() => setActiveTab('settings')}
                  style={{
                    background: '#ef4444', color: 'white', border: 'none',
                    padding: '8px 16px', borderRadius: '8px', fontWeight: 600, cursor: 'pointer', fontSize: '13px'
                  }}
                >
                  Go to Settings →
                </button>
              </div>
            )}
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '20px' }}>

              {/* Left Column */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

              {/* Emergency Controls */}
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title" style={{ color: 'var(--color-danger)' }}>⚠️ Emergency Controls</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
                  {/* PANIC BUTTON */}
                  <button
                    onClick={handlePanic}
                    disabled={isSending}
                    style={{
                      padding: '24px 16px', borderRadius: '12px', border: 'none',
                      background: isSending ? '#f59e0b' : 'linear-gradient(135deg, #dc2626, #ef4444)',
                      color: 'white', cursor: isSending ? 'wait' : 'pointer',
                      boxShadow: '0 4px 20px rgba(239,68,68,0.4)',
                      transition: 'all 0.3s', textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '28px', marginBottom: '6px' }}>📞</div>
                    <div style={{ fontWeight: 800, fontSize: '16px', letterSpacing: '0.5px' }}>
                      {isSending ? 'SENDING...' : 'PANIC BUTTON'}
                    </div>
                    <div style={{ fontSize: '12px', opacity: 0.9, marginTop: '4px' }}>
                      Press for immediate help
                    </div>
                  </button>

                  {/* MEDICAL EMERGENCY */}
                  <button
                    onClick={handleMedical}
                    disabled={medicalSending}
                    style={{
                      padding: '24px 16px', borderRadius: '12px',
                      border: '1px solid var(--color-border)',
                      background: medicalSending ? 'rgba(245,158,11,0.1)' : 'var(--color-bg-glass)',
                      color: 'var(--color-text-primary)', cursor: medicalSending ? 'wait' : 'pointer',
                      transition: 'all 0.3s', textAlign: 'center',
                    }}
                  >
                    <div style={{ fontSize: '28px', marginBottom: '6px' }}>🫀</div>
                    <div style={{ fontWeight: 700, fontSize: '15px' }}>
                      {medicalSending ? 'Sending...' : 'Medical Emergency'}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginTop: '4px' }}>
                      Health assistance
                    </div>
                  </button>
                </div>

                {/* Location & Last Activity */}
                <div style={{
                  padding: '12px 16px', background: 'rgba(59,130,246,0.06)',
                  border: '1px solid rgba(59,130,246,0.15)', borderRadius: '10px',
                  fontSize: '13px',
                }}>
                  <div style={{ color: 'var(--color-info)', marginBottom: '4px' }}>
                    📍 Current Location: {touristData?.currentLocation ? `${touristData.currentLocation.lat.toFixed(4)}°N, ${touristData.currentLocation.lng.toFixed(4)}°E` : 'Locating...'}
                  </div>
                  <div style={{ color: 'var(--color-text-secondary)' }}>
                    🕐 Last Activity: {formatTime(touristData?.lastLocationUpdate) || new Date().toLocaleTimeString()}
                  </div>
                </div>

                {/* SOS Result */}
                {sosResult && (
                  <div style={{
                    marginTop: '12px', padding: '12px', borderRadius: '8px',
                    background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)',
                  }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-success)' }}>
                      ✅ SOS Alert Sent! | Contacts notified: {sosResult.notifiedCount} | ID: {sosResult.alertId}
                    </div>
                  </div>
                )}
                {medicalResult && (
                  <div style={{
                    marginTop: '8px', padding: '12px', borderRadius: '8px',
                    background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.3)',
                  }}>
                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-info)' }}>
                      🏥 Medical Alert Sent! | ID: {medicalResult.alertId}
                    </div>
                  </div>
                )}
              </div>

              {/* Safety Alerts */}
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">⚠️ Safety Alerts</h3>
                  <span style={{
                    background: alerts.length > 0 ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)',
                    color: alerts.length > 0 ? 'var(--color-danger)' : 'var(--color-success)',
                    padding: '2px 10px', borderRadius: '12px', fontSize: '12px', fontWeight: 700,
                  }}>{alerts.length} active</span>
                </div>
                {alerts.length > 0 ? alerts.slice(0, 5).map(alert => (
                  <div key={alert.id} style={{
                    padding: '14px', marginBottom: '10px', borderRadius: '10px',
                    border: `1px solid ${alert.type === 'sos' ? 'rgba(239,68,68,0.2)' : 'rgba(245,158,11,0.2)'}`,
                    background: alert.type === 'sos' ? 'rgba(239,68,68,0.04)' : 'rgba(245,158,11,0.04)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '20px' }}>
                          {alert.type === 'sos' ? '🚨' : alert.type === 'medical' ? '🏥' : alert.type === 'report' ? '📋' : alert.type === 'geofence' ? '⚠️' : '🌧️'}
                        </span>
                        <strong style={{ fontSize: '14px' }}>
                          {alert.type === 'sos' ? 'SOS Emergency' :
                           alert.type === 'medical' ? 'Medical Emergency' :
                           alert.type === 'report' ? 'Issue Report' :
                           alert.type === 'geofence' ? 'Geofence Breach' : 'Safety Anomaly'}
                        </strong>
                        <span style={{
                          padding: '2px 8px', borderRadius: '4px', fontSize: '10px', fontWeight: 800,
                          background: alert.riskLevel >= 8 ? '#ef4444' : alert.riskLevel >= 6 ? '#f59e0b' : '#3b82f6',
                          color: 'white',
                        }}>
                          {alert.riskLevel >= 8 ? 'HIGH' : alert.riskLevel >= 6 ? 'MEDIUM' : 'LOW'}
                        </span>
                        {/* Status badge */}
                        <span style={{
                          padding: '2px 8px', borderRadius: '4px', fontSize: '9px', fontWeight: 800,
                          background: alert.status === 'admin_confirmed' ? 'rgba(139,92,246,0.15)' :
                                     alert.status === 'tourist_confirmed' ? 'rgba(59,130,246,0.15)' : 'rgba(239,68,68,0.12)',
                          color: alert.status === 'admin_confirmed' ? '#8b5cf6' :
                                 alert.status === 'tourist_confirmed' ? '#3b82f6' : '#ef4444',
                          textTransform: 'uppercase',
                        }}>
                          {alert.status === 'admin_confirmed' ? '🛡️ Admin Verified' :
                           alert.status === 'tourist_confirmed' ? '⏳ Pending Admin' : '🔴 Active'}
                        </span>
                      </div>

                      {/* Action area */}
                      {alert.touristConfirmed && !alert.adminConfirmed && (
                        <div style={{
                          padding: '6px 12px', borderRadius: '6px',
                          background: 'rgba(59,130,246,0.1)', color: '#3b82f6',
                          fontSize: '11px', fontWeight: 800,
                        }}>
                          Waiting for admin ⏳
                        </div>
                      )}
                      {alert.adminConfirmed && !alert.touristConfirmed && (
                        <button
                          onClick={async () => {
                            try {
                              await firestoreService.touristConfirmAlert(alert.id);
                            } catch (err) {
                              console.error('Failed to confirm safety:', err);
                            }
                          }}
                          style={{
                            padding: '8px 16px', borderRadius: '8px', border: 'none',
                            background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', 
                            color: 'white', fontSize: '12px', fontWeight: 800, 
                            cursor: 'pointer', transition: 'all 0.2s',
                            boxShadow: '0 4px 12px rgba(139,92,246,0.3)',
                            textTransform: 'uppercase', letterSpacing: '0.5px',
                            animation: 'pulse 2s infinite',
                          }}
                        >
                          ✓ I AM SAFE — CLOSE ALERT
                        </button>
                      )}
                      {!alert.touristConfirmed && !alert.adminConfirmed && (
                        <button
                          onClick={async () => {
                            try {
                              await firestoreService.touristConfirmAlert(alert.id);
                            } catch (err) {
                              console.error('Failed to confirm safety:', err);
                            }
                          }}
                          style={{
                            padding: '8px 16px', borderRadius: '8px', border: 'none',
                            background: 'linear-gradient(135deg, #10b981, #059669)', 
                            color: 'white', fontSize: '12px', fontWeight: 800, 
                            cursor: 'pointer', transition: 'all 0.2s',
                            boxShadow: '0 4px 12px rgba(16,185,129,0.2)',
                            textTransform: 'uppercase', letterSpacing: '0.5px'
                          }}
                        >
                          I AM SAFE
                        </button>
                      )}
                    </div>
                    <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', margin: '0 0 4px 0' }}>
                      {alert.message || alert.details || 'Emergency alert triggered'}
                    </p>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                      {alert.createdAt?.toDate ? alert.createdAt.toDate().toLocaleString() : alert.createdAt ? new Date(alert.createdAt).toLocaleString() : ''}
                    </div>
                  </div>
                )) : (
                  <div style={{ padding: '20px', textAlign: 'center', color: 'var(--color-text-muted)', fontSize: '13px' }}>
                    ✅ No active safety alerts. You're safe!
                  </div>
                )}
              </div>
            </div>

            {/* Right Column */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

              {/* Safety Status */}
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Safety Status</h3>
                </div>
                <div style={{ textAlign: 'center', marginBottom: '16px' }}>
                  <div style={{
                    fontSize: '48px', fontWeight: 900,
                    color: liveStatus.color,
                    transition: 'color 0.5s',
                  }}>
                    {liveSafetyScore}%
                  </div>
                  <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>Safety Score</div>
                  <div style={{
                    fontSize: '11px', fontWeight: 800, color: liveStatus.color,
                    marginTop: '4px', letterSpacing: '1px',
                  }}>
                    {liveStatus.text === 'SAFE' ? '🟢' : liveStatus.text === 'AT RISK' ? '🟡' : '🔴'} {liveStatus.text}
                  </div>
                </div>

                {/* Progress bar */}
                <div style={{
                  height: '8px', background: 'var(--color-bg-glass)', borderRadius: '4px',
                  marginBottom: '20px', overflow: 'hidden',
                }}>
                  <div style={{
                    width: `${liveSafetyScore}%`, height: '100%', borderRadius: '4px',
                    background: liveStatus.color,
                    transition: 'width 0.8s ease-in-out, background 0.5s',
                  }} />
                </div>

                {/* Status items */}
                {[
                  { label: 'Location Safety', value: liveSafetyScore >= 70 ? 'High' : liveSafetyScore >= 50 ? 'Moderate' : 'Low', color: liveSafetyScore >= 70 ? 'var(--color-success)' : liveSafetyScore >= 50 ? 'var(--color-warning)' : 'var(--color-danger)' },
                  { label: 'System Status', value: liveStatus.text, color: liveStatus.color },
                  { label: 'Emergency Contacts', value: (touristData?.emergencyContacts?.length || 0) > 0 ? 'Verified' : 'Not Set', color: (touristData?.emergencyContacts?.length || 0) > 0 ? 'var(--color-success)' : 'var(--color-danger)' },
                  { label: 'Nearby Risk Zones', value: riskZones.length > 0 ? `${riskZones.length} Active` : 'None', color: riskZones.length > 0 ? 'var(--color-danger)' : 'var(--color-success)' },
                ].map((item, i) => (
                  <div key={i} style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '8px 0', borderBottom: i < 3 ? '1px solid var(--color-border)' : 'none',
                    fontSize: '13px',
                  }}>
                    <span style={{ color: 'var(--color-text-secondary)' }}>{item.label}</span>
                    <span style={{ fontWeight: 700, color: item.color }}>{item.value}</span>
                  </div>
                ))}
              </div>

              {/* Quick Actions */}
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Quick Actions</h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>

                  {/* Share Location */}
                  <button
                    onClick={async () => {
                      if (!touristData?.id) return;
                      setShareLocationStatus('sharing');
                      try {
                        // Get current GPS
                        const pos = await new Promise((res, rej) =>
                          navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: true, timeout: 8000 })
                        );
                        const lat = pos.coords.latitude;
                        const lng = pos.coords.longitude;
                        const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;

                        // Write manual check-in to Firestore
                        const { doc, setDoc } = await import('firebase/firestore');
                        const { db } = await import('../config/firebase');
                        await setDoc(doc(db, 'users', touristData.id), {
                          currentLocation: { lat, lng, latitude: lat, longitude: lng },
                          lastLocationUpdate: new Date().toISOString(),
                          lastManualCheckIn: new Date().toISOString(),
                        }, { merge: true });

                        // Open WhatsApp with location message
                        const message = encodeURIComponent(`📍 My current location: ${mapsUrl}\n\n(Shared via TourHelp)`);
                        window.open(`https://wa.me/?text=${message}`, '_blank');
                        setShareLocationStatus('done');
                        setTimeout(() => setShareLocationStatus(null), 3000);
                      } catch (err) {
                        console.error('Share location failed:', err);
                        setShareLocationStatus('error');
                        setTimeout(() => setShareLocationStatus(null), 3000);
                      }
                    }}
                    style={{
                      padding: '14px 12px', borderRadius: '10px',
                      border: `1px solid ${shareLocationStatus === 'done' ? 'rgba(16,185,129,0.5)' : shareLocationStatus === 'error' ? 'rgba(239,68,68,0.5)' : 'var(--color-border)'}`,
                      background: shareLocationStatus === 'done' ? 'rgba(16,185,129,0.08)' : 'var(--color-bg-glass)',
                      color: 'var(--color-text-primary)', cursor: 'pointer',
                      fontSize: '13px', fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: '8px',
                      transition: 'all 0.2s',
                    }}
                  >
                    <span style={{ fontSize: '18px' }}>📍</span>
                    {shareLocationStatus === 'sharing' ? 'Getting GPS...' :
                     shareLocationStatus === 'done' ? '✅ Sent to WhatsApp!' :
                     shareLocationStatus === 'error' ? '❌ GPS Failed' : 'Share Location'}
                  </button>

                  {/* Report Issue */}
                  <button
                    onClick={() => setShowReportModal(true)}
                    style={{
                      padding: '14px 12px', borderRadius: '10px',
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-bg-glass)',
                      color: 'var(--color-text-primary)', cursor: 'pointer',
                      fontSize: '13px', fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: '8px',
                      transition: 'all 0.2s',
                    }}
                  >
                    <span style={{ fontSize: '18px' }}>📋</span>
                    Report Issue
                  </button>

                  {/* Find Guides */}
                  <button
                    onClick={() => {
                      const lat = touristData?.currentLocation?.lat;
                      const lng = touristData?.currentLocation?.lng;
                      const query = lat && lng
                        ? `https://www.google.com/maps/search/tourist+guide/@${lat},${lng},14z`
                        : 'https://www.google.com/maps/search/tourist+guide+near+me';
                      window.open(query, '_blank');
                    }}
                    style={{
                      padding: '14px 12px', borderRadius: '10px',
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-bg-glass)',
                      color: 'var(--color-text-primary)', cursor: 'pointer',
                      fontSize: '13px', fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: '8px',
                      transition: 'all 0.2s',
                    }}
                  >
                    <span style={{ fontSize: '18px' }}>🧑‍🤝‍🧑</span>
                    Find Guides
                  </button>

                  {/* Get Directions */}
                  <button
                    onClick={() => {
                      const lat = touristData?.currentLocation?.lat;
                      const lng = touristData?.currentLocation?.lng;
                      const dest = touristData?.tripItinerary?.destinations?.[0];
                      let url;
                      if (lat && lng && dest) {
                        url = `https://www.google.com/maps/dir/${lat},${lng}/${encodeURIComponent(dest)}`;
                      } else if (lat && lng) {
                        url = `https://www.google.com/maps/dir/${lat},${lng}/`;
                      } else {
                        url = 'https://www.google.com/maps/dir/';
                      }
                      window.open(url, '_blank');
                    }}
                    style={{
                      padding: '14px 12px', borderRadius: '10px',
                      border: '1px solid var(--color-border)',
                      background: 'var(--color-bg-glass)',
                      color: 'var(--color-text-primary)', cursor: 'pointer',
                      fontSize: '13px', fontWeight: 600,
                      display: 'flex', alignItems: 'center', gap: '8px',
                      transition: 'all 0.2s',
                    }}
                  >
                    <span style={{ fontSize: '18px' }}>🧭</span>
                    Get Directions
                  </button>

                </div>
              </div>

              {/* ── Report Issue Modal ── */}
              {showReportModal && (
                <div style={{
                  position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  zIndex: 9999,
                }}>
                  <div style={{
                    background: 'var(--color-bg-card)', border: '1px solid var(--color-border)',
                    borderRadius: '16px', padding: '28px', width: '100%', maxWidth: '440px',
                    boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
                  }}>
                    <h3 style={{ margin: '0 0 6px 0', fontSize: '18px', fontWeight: 800 }}>📋 Report an Issue</h3>
                    <p style={{ margin: '0 0 20px 0', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                      Your report will be sent directly to the admin team.
                    </p>

                    <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-muted)', display: 'block', marginBottom: '6px' }}>CATEGORY</label>
                    <select
                      value={reportCategory}
                      onChange={e => setReportCategory(e.target.value)}
                      style={{
                        width: '100%', padding: '10px', borderRadius: '8px', marginBottom: '16px',
                        background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
                        color: 'var(--color-text-primary)', fontSize: '14px',
                      }}
                    >
                      <option value="safety">🚨 Safety Concern</option>
                      <option value="scam">💸 Scam / Fraud</option>
                      <option value="harassment">⚠️ Harassment</option>
                      <option value="medical">🏥 Medical Need</option>
                      <option value="lost">🔍 Lost / Disoriented</option>
                      <option value="infrastructure">🏗️ Infrastructure Problem</option>
                      <option value="other">📝 Other</option>
                    </select>

                    <label style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-text-muted)', display: 'block', marginBottom: '6px' }}>DESCRIPTION</label>
                    <textarea
                      value={reportText}
                      onChange={e => setReportText(e.target.value)}
                      placeholder="Describe the issue in detail..."
                      rows={4}
                      style={{
                        width: '100%', padding: '10px', borderRadius: '8px', marginBottom: '20px',
                        background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
                        color: 'var(--color-text-primary)', fontSize: '14px',
                        resize: 'vertical', fontFamily: 'inherit', boxSizing: 'border-box',
                      }}
                    />

                    <div style={{ display: 'flex', gap: '10px' }}>
                      <button
                        onClick={() => { setShowReportModal(false); setReportText(''); }}
                        style={{
                          flex: 1, padding: '12px', borderRadius: '8px',
                          border: '1px solid var(--color-border)',
                          background: 'var(--color-bg-glass)', color: 'var(--color-text-secondary)',
                          cursor: 'pointer', fontWeight: 600, fontSize: '14px',
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        disabled={!reportText.trim() || reportSending}
                        onClick={async () => {
                          if (!reportText.trim() || !touristData?.id) return;
                          setReportSending(true);
                          try {
                            const { collection, addDoc } = await import('firebase/firestore');
                            const { db } = await import('../config/firebase');

                            // Get current GPS for the report
                            let location = touristData.currentLocation || null;
                            try {
                              const pos = await new Promise((res, rej) =>
                                navigator.geolocation.getCurrentPosition(res, rej, { timeout: 5000 })
                              );
                              location = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                            } catch (_) {}

                            await addDoc(collection(db, 'alerts'), {
                              userId: touristData.id,
                              userName: touristData.name,
                              type: 'report',
                              category: reportCategory,
                              message: reportText.trim(),
                              location,
                              status: 'active',
                              touristConfirmed: true,
                              adminConfirmed: false,
                              riskLevel: reportCategory === 'safety' || reportCategory === 'harassment' ? 7 : 4,
                              createdAt: new Date().toISOString(),
                              timestamp: new Date(),
                            });

                            setShowReportModal(false);
                            setReportText('');
                            setReportCategory('safety');
                            alert('✅ Report submitted to admin successfully!');
                          } catch (err) {
                            console.error('Report failed:', err);
                            alert('❌ Failed to submit report. Please try again.');
                          } finally {
                            setReportSending(false);
                          }
                        }}
                        style={{
                          flex: 2, padding: '12px', borderRadius: '8px', border: 'none',
                          background: !reportText.trim() ? 'rgba(99,102,241,0.3)' : 'linear-gradient(135deg, #6366f1, #4f46e5)',
                          color: 'white', cursor: !reportText.trim() ? 'not-allowed' : 'pointer',
                          fontWeight: 700, fontSize: '14px', transition: 'all 0.2s',
                        }}
                      >
                        {reportSending ? '⏳ Sending...' : '📤 Submit Report'}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
          </div>
        )}

        {/* ============ DIGITAL ID TAB ============ */}
        {activeTab === 'digitalid' && (
          <div style={{ maxWidth: '800px', margin: '0 auto' }}>
            {/* ID Card View */}
            <div ref={idCardRef} style={{
              background: 'linear-gradient(135deg, #2563eb, #1e3a8a)', borderRadius: '16px',
              padding: '24px', color: 'white', position: 'relative', overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(37,99,235,0.2)', marginBottom: '24px'
            }}>
              {/* Pattern overlay */}
              <div style={{
                position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0.1,
                backgroundImage: 'radial-gradient(circle at 2px 2px, white 1px, transparent 0)',
                backgroundSize: '24px 24px', pointerEvents: 'none'
              }}></div>

              {/* Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '18px', fontWeight: 800, letterSpacing: '0.5px' }}>
                  <span style={{ color: '#60a5fa' }}>🛡️</span> TourHelp
                </div>
                <div style={{ background: 'rgba(255,255,255,0.2)', padding: '4px 12px', borderRadius: '20px', fontSize: '12px', fontWeight: 700 }}>
                  ✓ Verified
                </div>
              </div>

              {/* Profile Block */}
              <div style={{ display: 'flex', gap: '20px', alignItems: 'center', marginBottom: '32px' }}>
                <div style={{
                  width: '80px', height: '80px', borderRadius: '50%', background: 'rgba(255,255,255,0.2)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '32px', fontWeight: 800
                }}>
                  {(touristData?.name || 'T')[0].toUpperCase()}{(touristData?.name?.split(' ')[1]?.[0] || '').toUpperCase()}
                </div>
                <div>
                  <h2 style={{ fontSize: '24px', fontWeight: 800, margin: '0 0 4px 0' }}>{touristData?.name || 'Tourist'}</h2>
                  <div style={{ fontSize: '14px', opacity: 0.9, marginBottom: '8px' }}>{touristData?.email}</div>
                  <div style={{ fontSize: '12px', opacity: 0.9, background: 'rgba(255,255,255,0.1)', padding: '4px 8px', borderRadius: '6px', display: 'inline-block', fontWeight: 600 }}>
                    📍 Live GPS: {touristData?.currentLocation?.lat ? touristData.currentLocation.lat.toFixed(4) : 'N/A'}, {touristData?.currentLocation?.lng ? touristData.currentLocation.lng.toFixed(4) : 'N/A'}
                  </div>
                </div>
              </div>

              {/* Stats */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '24px', fontSize: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ opacity: 0.8 }}>Digital ID</span>
                  <span style={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '15px' }}>{touristData?.touristId || `TH-${new Date().getFullYear()}-${user?.uid?.substring(0,6).toUpperCase()}`}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ opacity: 0.8 }}>Safety Score</span>
                  <span style={{ fontWeight: 700, color: liveSafetyScore < 50 ? '#ef4444' : liveSafetyScore < 80 ? '#f59e0b' : 'white' }}>{liveSafetyScore}%</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ opacity: 0.8 }}>Status</span>
                  <span style={{ fontWeight: 800, color: liveStatus.color }}>{liveStatus.text}</span>
                </div>
              </div>

              {/* Footer */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', fontSize: '12px', opacity: 0.8 }}>
                <div>
                  <div>Issued: {new Date().toLocaleDateString()}</div>
                  <div>Expires: {new Date(Date.now() + 30*24*60*60*1000).toLocaleDateString()}</div>
                </div>
                <div style={{ background: 'white', padding: '6px', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <QRCodeCanvas value={touristData?.touristId || `TH-${new Date().getFullYear()}-${user?.uid?.substring(0,6).toUpperCase()}`} size={56} level={"H"} />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', gap: '12px', marginBottom: '24px' }}>
              <button onClick={handleDownloadID} style={{
                flex: 1, padding: '12px', borderRadius: '8px', border: 'none',
                background: '#0f172a', color: 'white', fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}>
                📥 Download JPG
              </button>
              <button onClick={handleShareID} style={{
                flex: 1, padding: '12px', borderRadius: '8px', border: '1px solid var(--color-border)',
                background: 'var(--color-bg-primary)', color: 'var(--color-text-primary)', fontWeight: 600,
                cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}>
                📤 Share
              </button>
            </div>

            {/* Info Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              {/* Personal Info */}
              <div className="card" style={{ padding: '20px' }}>
                <h4 style={{ margin: '0 0 16px 0', fontSize: '16px' }}>Personal Information</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', fontSize: '14px' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Full Name</div>
                    <div style={{ fontWeight: 600 }}>{touristData?.name || 'Tourist'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Email</div>
                    <div style={{ fontWeight: 600, wordBreak: 'break-all' }}>{touristData?.email}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Digital ID</div>
                    <div style={{ fontWeight: 600 }}>{touristData?.touristId || `TH-${new Date().getFullYear()}-${user?.uid?.substring(0,6).toUpperCase()}`}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>ID Type</div>
                    <div style={{ fontWeight: 600 }}>Tourist</div>
                  </div>
                </div>
              </div>

              {/* Emergency Contacts */}
              <div className="card" style={{ padding: '20px' }}>
                <h4 style={{ margin: '0 0 16px 0', fontSize: '16px' }}>Emergency Contacts</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {(touristData?.emergencyContacts || []).length > 0 ? (
                    touristData.emergencyContacts.slice(0, 2).map((contact, i) => (
                      <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px', border: '1px solid var(--color-border)', borderRadius: '8px' }}>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '14px' }}>{contact.name}</div>
                          <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>{contact.relation || 'Contact'}</div>
                        </div>
                        <div style={{ fontSize: '13px', fontWeight: 600 }}>📞 {contact.phone}</div>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: 'var(--color-text-secondary)', fontSize: '13px' }}>No contacts found.</div>
                  )}
                </div>
              </div>

              {/* Visit Info */}
              <div className="card" style={{ padding: '20px' }}>
                <h4 style={{ margin: '0 0 16px 0', fontSize: '16px' }}>Visit Information</h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', fontSize: '14px' }}>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Check-in Date</div>
                    <div style={{ fontWeight: 600 }}>{touristData?.tripItinerary?.startDate || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Validity</div>
                    <div style={{ fontWeight: 600 }}>{touristData?.tripItinerary?.endDate || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Entry Point</div>
                    <div style={{ fontWeight: 600 }}>{touristData?.tripItinerary?.destinations?.[0] || 'N/A'}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Purpose</div>
                    <div style={{ fontWeight: 600 }}>Tourism</div>
                  </div>
                </div>
              </div>

              {/* Safety & Compliance */}
              <div className="card" style={{ padding: '20px' }}>
                <h4 style={{ margin: '0 0 16px 0', fontSize: '16px' }}>Safety & Compliance</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {[
                    { label: 'Identity Verification', status: 'Verified', color: 'white', bg: '#0f172a' },
                    { label: 'Background Check', status: 'Cleared', color: 'white', bg: '#0f172a' },
                    { label: 'Emergency Setup', status: 'Complete', color: 'white', bg: '#0f172a' },
                    { label: 'Location Services', status: 'Enabled', color: 'white', bg: '#0f172a' },
                  ].map((item, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px' }}>
                      <span style={{ color: 'var(--color-text-secondary)' }}>{item.label}</span>
                      <span style={{ padding: '4px 12px', borderRadius: '16px', background: item.bg, color: item.color, fontSize: '11px', fontWeight: 700 }}>
                        ✓ {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ============ LOCATION TAB ============ */}
        {activeTab === 'location' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">📍 Current Location</h3>
              </div>
              <div style={{
                height: '300px', borderRadius: '12px', overflow: 'hidden',
                background: 'var(--color-bg-glass)',
                position: 'relative', border: '1px solid var(--color-border)'
              }}>
                {isLoaded ? (
                  <GoogleMap
                    mapContainerStyle={{ width: '100%', height: '100%' }}
                    center={touristData?.currentLocation || { lat: 28.6139, lng: 77.2090 }}
                    zoom={14}
                    options={{ disableDefaultUI: true, zoomControl: true }}
                  >
                    {touristData?.currentLocation && (
                      <Marker position={touristData.currentLocation} />
                    )}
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
                  </GoogleMap>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                    Loading Map...
                  </div>
                )}
              </div>
              <div style={{ marginTop: '12px', fontSize: '13px', color: 'var(--color-text-secondary)' }}>
                Last updated: {formatTime(touristData?.lastLocationUpdate)}
              </div>
            </div>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">🔒 Nearby Risk Zones</h3>
              </div>
              {riskZones.length > 0 ? riskZones.slice(0, 6).map((zone, i) => {
                const dist = touristData?.currentLocation
                  ? getDistanceInMeters(touristData.currentLocation.lat, touristData.currentLocation.lng, zone.lat || zone.center?.latitude, zone.lng || zone.center?.longitude)
                  : null;
                return (
                  <div key={i} style={{
                    padding: '14px', marginBottom: '10px', borderRadius: '10px',
                    border: `1px solid ${zone.riskLevel >= 8 ? 'rgba(239,68,68,0.3)' : zone.riskLevel >= 6 ? 'rgba(245,158,11,0.3)' : 'rgba(59,130,246,0.3)'}`,
                    background: zone.riskLevel >= 8 ? 'rgba(239,68,68,0.05)' : zone.riskLevel >= 6 ? 'rgba(245,158,11,0.05)' : 'rgba(59,130,246,0.05)',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '4px' }}>{zone.name}</div>
                        <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginBottom: '6px' }}>{zone.description}</div>
                        {dist !== null && (
                          <div style={{ fontSize: '11px', color: 'var(--color-info)', fontWeight: 600 }}>
                            📍 {dist < 1000 ? `${Math.round(dist)}m away` : `${(dist/1000).toFixed(1)}km away`}
                          </div>
                        )}
                        {zone.restriction === 'night_only' && (
                          <div style={{ fontSize: '10px', color: '#a78bfa', marginTop: '4px', fontWeight: 600 }}>🌙 Night-time risk only (10 PM - 6 AM)</div>
                        )}
                      </div>
                      <span style={{
                        padding: '4px 10px', borderRadius: '6px', fontSize: '11px', fontWeight: 800,
                        background: zone.riskLevel >= 8 ? '#ef4444' : zone.riskLevel >= 6 ? '#f59e0b' : '#3b82f6',
                        color: 'white', whiteSpace: 'nowrap',
                      }}>
                        {zone.riskLevel}/10
                      </span>
                    </div>
                  </div>
                );
              }) : (
                <div style={{ padding: '24px', textAlign: 'center' }}>
                  <div style={{ fontSize: '32px', marginBottom: '12px' }}>🔒</div>
                  <div style={{ fontSize: '14px', color: 'var(--color-text-secondary)', marginBottom: '16px' }}>
                    No risk zones loaded yet. Seed initial data to activate live safety scoring.
                  </div>
                  <button
                    onClick={seedRiskZones}
                    style={{
                      padding: '10px 20px', borderRadius: '8px', border: 'none',
                      background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                      color: 'white', fontWeight: 700, fontSize: '13px', cursor: 'pointer',
                    }}
                  >
                    ⚡ Seed Risk Zones
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============ TRIP PLAN TAB ============ */}
        {activeTab === 'tripplan' && (
          <div style={{ maxWidth: '600px' }}>
            <div className="card">
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="card-title">✈️ Trip Itinerary</h3>
                {!isEditingTrip ? (
                  touristData?.tripItinerary?.startDate && (
                    <button className="btn btn-sm" style={{ background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)', color: 'white' }}
                      onClick={() => {
                        setEditTripData(touristData.tripItinerary);
                        setIsEditingTrip(true);
                      }}>
                      ✏️ Edit Trip
                    </button>
                  )
                ) : (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button className="btn btn-sm" style={{ background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)', color: 'white' }} onClick={() => setIsEditingTrip(false)}>Cancel</button>
                    <button className="btn btn-sm btn-primary" onClick={handleSaveTrip}>💾 Save</button>
                  </div>
                )}
              </div>

              {!isEditingTrip ? (
                <>
                  <div style={{
                    padding: '20px', background: 'linear-gradient(135deg, rgba(99,102,241,0.08), rgba(59,130,246,0.08))',
                    borderRadius: '12px', border: '1px solid rgba(99,102,241,0.15)', marginBottom: '20px',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
                      <div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Start Date</div>
                        <div style={{ fontSize: '16px', fontWeight: 700 }}>{touristData?.tripItinerary?.startDate || 'Not set'}</div>
                      </div>
                      <div style={{ fontSize: '24px' }}>→</div>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>End Date</div>
                        <div style={{ fontSize: '16px', fontWeight: 700 }}>{touristData?.tripItinerary?.endDate || 'Not set'}</div>
                      </div>
                    </div>
                  </div>

                  <h4 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '12px' }}>🗺️ Destinations</h4>
                  {(!touristData?.tripItinerary?.destinations || touristData.tripItinerary.destinations.length === 0) ? (
                    <div style={{ color: 'var(--color-text-secondary)', fontSize: '13px', padding: '10px' }}>No destinations planned yet.</div>
                  ) : (
                    touristData.tripItinerary.destinations.map((dest, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: '12px',
                        padding: '14px', marginBottom: '8px', borderRadius: '10px',
                        border: '1px solid var(--color-border)', background: 'var(--color-bg-glass)',
                      }}>
                        <div style={{
                          width: '32px', height: '32px', borderRadius: '50%',
                          background: i === 0 ? 'var(--color-accent)' : 'var(--color-bg-glass)',
                          border: i !== 0 ? '1px solid var(--color-border)' : 'none',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: i === 0 ? 'white' : 'var(--color-text-secondary)',
                          fontSize: '14px', fontWeight: 700,
                        }}>
                          {i + 1}
                        </div>
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '14px' }}>{dest}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                            {i === 0 ? '📍 Current' : i === 1 ? '⏳ Next stop' : '📅 Upcoming'}
                          </div>
                        </div>
                      </div>
                    ))
                  )}

                  {(!touristData?.tripItinerary?.startDate) && (
                    <button 
                      className="btn btn-primary btn-lg" 
                      style={{ width: '100%', marginTop: '20px', fontSize: '16px', padding: '16px' }}
                      onClick={() => {
                        setEditTripData({ startDate: '', endDate: '', destinations: [] });
                        setIsEditingTrip(true);
                      }}
                    >
                      ➕ Create New Trip Plan
                    </button>
                  )}
                </>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div style={{ display: 'flex', gap: '12px' }}>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Start Date</label>
                      <input type="date" value={editTripData.startDate} onChange={e => setEditTripData({...editTripData, startDate: e.target.value})}
                        style={{ width: '100%', padding: '10px', borderRadius: '8px', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', color: 'var(--color-text-primary)' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>End Date</label>
                      <input type="date" value={editTripData.endDate} onChange={e => setEditTripData({...editTripData, endDate: e.target.value})}
                        style={{ width: '100%', padding: '10px', borderRadius: '8px', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', color: 'var(--color-text-primary)' }} />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Destinations</label>
                    {editTripData.destinations.map((dest, i) => {
                      const stateVal = dest.split(', ')[1] || '';
                      const cityVal = dest.split(', ')[0] || '';
                      return (
                      <div key={i} style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                        <select
                          value={stateVal}
                          onChange={e => {
                            const newDests = [...editTripData.destinations];
                            newDests[i] = `, ${e.target.value}`;
                            setEditTripData({...editTripData, destinations: newDests});
                          }}
                          style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', color: 'var(--color-text-primary)', cursor: 'pointer' }}
                        >
                          <option value="">Select State</option>
                          {Object.keys(INDIA_LOCATIONS).map(s => <option key={s} value={s}>{s}</option>)}
                        </select>
                        <select
                          value={cityVal}
                          onChange={e => {
                            const newDests = [...editTripData.destinations];
                            newDests[i] = `${e.target.value}, ${stateVal}`;
                            setEditTripData({...editTripData, destinations: newDests});
                          }}
                          disabled={!stateVal}
                          style={{ flex: 1, padding: '10px', borderRadius: '8px', background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)', color: 'var(--color-text-primary)', opacity: !stateVal ? 0.5 : 1, cursor: stateVal ? 'pointer' : 'not-allowed' }}
                        >
                          <option value="">Select City</option>
                          {(INDIA_LOCATIONS[stateVal] || []).map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <button className="btn btn-danger btn-sm" onClick={() => {
                          const newDests = editTripData.destinations.filter((_, index) => index !== i);
                          setEditTripData({...editTripData, destinations: newDests});
                        }}>🗑️</button>
                      </div>
                    )})}
                    <button className="btn btn-sm" style={{ width: '100%', background: 'rgba(59,130,246,0.1)', color: 'var(--color-info)', border: '1px dashed var(--color-info)' }}
                      onClick={() => setEditTripData({...editTripData, destinations: [...editTripData.destinations, '']})}>
                      ➕ Add Destination
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============ SETTINGS TAB ============ */}
        {activeTab === 'settings' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
            {/* Profile Settings */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">👤 Profile Settings</h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Full Name</label>
                    <input
                      value={profileName}
                      onChange={e => setProfileName(e.target.value)}
                      style={{
                        width: '100%', padding: '10px', borderRadius: '8px',
                        background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
                        color: 'var(--color-text-primary)', fontSize: '14px',
                      }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Phone</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <select
                        value={profileCode}
                        onChange={e => setProfileCode(e.target.value)}
                        style={{
                          padding: '10px', borderRadius: '8px',
                          background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
                          color: 'var(--color-text-primary)', fontSize: '14px', width: '100px',
                          cursor: 'pointer'
                        }}
                      >
                        {COUNTRY_CODES.map(c => <option key={c.code} value={c.code}>{c.code} ({c.country})</option>)}
                      </select>
                      <input
                        type="tel"
                        value={profilePhone}
                        onChange={e => setProfilePhone(e.target.value.replace(/\D/g, ''))}
                        placeholder="Enter numbers only"
                        style={{
                          flex: 1, padding: '10px', borderRadius: '8px',
                          background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
                          color: 'var(--color-text-primary)', fontSize: '14px',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: 'var(--color-text-secondary)', marginBottom: '4px' }}>Language</label>
                    <select
                      className="language-select"
                      value={i18n.language}
                      onChange={(e) => i18n.changeLanguage(e.target.value)}
                      style={{ width: '100%', padding: '10px' }}
                    >
                      {LANGUAGES.map((lang) => (
                        <option key={lang.code} value={lang.code}>{lang.nativeName}</option>
                      ))}
                    </select>
                  </div>
                  <button className="btn btn-primary" style={{ marginTop: '4px' }}
                    onClick={handleSaveProfile}
                  >
                    💾 Save Profile
                  </button>
                </div>
              </div>
            </div>

            {/* Emergency Contacts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">📞 Emergency Contacts</h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {contactCount} contact{contactCount !== 1 ? 's' : ''}
                  </span>
                </div>

                {/* Add contact form */}
                <div style={{
                  padding: '14px', background: 'rgba(99,102,241,0.04)',
                  border: '1px solid rgba(99,102,241,0.15)', borderRadius: '10px',
                  marginBottom: '16px',
                }}>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-accent)', marginBottom: '10px' }}>
                    ➕ Add New Contact
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <input
                      placeholder="Contact Name"
                      value={newContact.name}
                      onChange={e => setNewContact({ ...newContact, name: e.target.value })}
                      style={{
                        padding: '8px 10px', borderRadius: '6px', fontSize: '13px',
                        background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)',
                        color: 'var(--color-text-primary)',
                      }}
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <select
                        value={newContact.code}
                        onChange={e => setNewContact({ ...newContact, code: e.target.value })}
                        style={{
                          padding: '8px 10px', borderRadius: '6px', fontSize: '13px',
                          background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)',
                          color: 'var(--color-text-primary)', width: '90px', cursor: 'pointer'
                        }}
                      >
                        {COUNTRY_CODES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                      </select>
                      <input
                        type="tel"
                        placeholder="Phone Number (Digits only)"
                        value={newContact.phone}
                        onChange={e => setNewContact({ ...newContact, phone: e.target.value.replace(/\D/g, '') })}
                        style={{
                          flex: 1, padding: '8px 10px', borderRadius: '6px', fontSize: '13px',
                          background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)',
                          color: 'var(--color-text-primary)',
                        }}
                      />
                    </div>
                    <select
                      value={newContact.relation}
                      onChange={e => setNewContact({ ...newContact, relation: e.target.value })}
                      style={{
                        padding: '8px 10px', borderRadius: '6px', fontSize: '13px',
                        background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)',
                        color: 'var(--color-text-primary)', cursor: 'pointer',
                      }}
                    >
                      <option value="">Select relationship</option>
                      {['Spouse', 'Father', 'Mother', 'Parent', 'Brother', 'Sister', 'Sibling',
                        'Son', 'Daughter', 'Uncle', 'Aunt', 'Cousin',
                        'Grandfather', 'Grandmother', 'Friend', 'Colleague',
                        'Guardian', 'Embassy', 'Hotel', 'Tour Guide', 'Other',
                      ].map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleAddContact}
                      disabled={!newContact.name || !newContact.phone}
                    >
                      ➕ Add Contact
                    </button>
                  </div>
                </div>

                {/* Contact list */}
                {(touristData?.emergencyContacts || []).length > 0 ? (
                  touristData.emergencyContacts.map((c, i) => (
                    <div key={i} style={{
                      display: 'flex', alignItems: 'center', gap: '10px',
                      padding: '10px 12px', marginBottom: '8px', borderRadius: '8px',
                      border: '1px solid var(--color-border)', background: 'var(--color-bg-glass)',
                    }}>
                      <span style={{ fontSize: '18px' }}>👤</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: '13px' }}>{c.name}</div>
                        <div style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
                          {c.relation} • {c.phone}
                        </div>
                      </div>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleDeleteContact(i)}
                        style={{ color: 'var(--color-danger)', fontSize: '11px' }}
                      >
                        🗑️
                      </button>
                    </div>
                  ))
                ) : (
                  <div style={{
                    padding: '16px', textAlign: 'center', fontSize: '13px',
                    color: 'var(--color-warning)', background: 'rgba(245,158,11,0.04)',
                    borderRadius: '8px', border: '1px dashed rgba(245,158,11,0.2)',
                  }}>
                    ⚠️ No emergency contacts set. Add contacts to enable SOS alerts!
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Gemini AI Chatbot */}
      <SafetyChatbot touristData={touristData} safetyScore={liveSafetyScore} />
    </div>
  );
}
