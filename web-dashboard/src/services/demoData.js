/**
 * Demo Data Service
 * Provides realistic mock data when running in demo mode without Firebase
 */

const DEMO_TOURISTS = [
  {
    id: 'tourist-001',
    name: 'Rahul Sharma',
    email: 'rahul@example.com',
    touristId: 'TH-K8F2A-XM9P',
    status: 'safe',
    safetyScore: 92,
    isTracking: true,
    language: 'hi',
    currentLocation: { lat: 28.6139, lng: 77.2090 }, // New Delhi
    lastLocationUpdate: new Date(Date.now() - 5 * 60000).toISOString(),
    emergencyContacts: [
      { name: 'Priya Sharma', phone: '+91-9876543210', relation: 'Wife' },
      { name: 'Amit Sharma', phone: '+91-9876543211', relation: 'Brother' },
    ],
    tripItinerary: {
      startDate: '2026-03-28',
      endDate: '2026-04-10',
      destinations: ['Delhi', 'Agra', 'Jaipur'],
    },
    createdAt: '2026-03-28T10:00:00Z',
  },
  {
    id: 'tourist-002',
    name: 'Emily Johnson',
    email: 'emily@example.com',
    touristId: 'TH-P3Q7B-YN4R',
    status: 'at_risk',
    safetyScore: 65,
    isTracking: true,
    language: 'en',
    currentLocation: { lat: 26.9124, lng: 75.7873 }, // Jaipur
    lastLocationUpdate: new Date(Date.now() - 35 * 60000).toISOString(),
    emergencyContacts: [
      { name: 'Mark Johnson', phone: '+1-5551234567', relation: 'Father' },
    ],
    tripItinerary: {
      startDate: '2026-03-25',
      endDate: '2026-04-05',
      destinations: ['Jaipur', 'Udaipur', 'Jodhpur'],
    },
    createdAt: '2026-03-25T14:30:00Z',
  },
  {
    id: 'tourist-003',
    name: 'Akira Tanaka',
    email: 'akira@example.com',
    touristId: 'TH-L5W9C-ZK2S',
    status: 'safe',
    safetyScore: 88,
    isTracking: true,
    language: 'en',
    currentLocation: { lat: 15.4909, lng: 73.8278 }, // Goa
    lastLocationUpdate: new Date(Date.now() - 2 * 60000).toISOString(),
    emergencyContacts: [
      { name: 'Yuki Tanaka', phone: '+81-9012345678', relation: 'Spouse' },
    ],
    tripItinerary: {
      startDate: '2026-04-01',
      endDate: '2026-04-15',
      destinations: ['Goa', 'Mumbai', 'Pune'],
    },
    createdAt: '2026-04-01T08:00:00Z',
  },
  {
    id: 'tourist-004',
    name: 'Maria Garcia',
    email: 'maria@example.com',
    touristId: 'TH-H7T4D-WF6U',
    status: 'emergency',
    safetyScore: 25,
    isTracking: false,
    language: 'en',
    currentLocation: { lat: 19.0760, lng: 72.8777 }, // Mumbai
    lastLocationUpdate: new Date(Date.now() - 120 * 60000).toISOString(),
    emergencyContacts: [
      { name: 'Carlos Garcia', phone: '+34-612345678', relation: 'Husband' },
      { name: 'Embassy Spain', phone: '+91-11-23793201', relation: 'Embassy' },
    ],
    tripItinerary: {
      startDate: '2026-03-20',
      endDate: '2026-04-08',
      destinations: ['Mumbai', 'Goa'],
    },
    createdAt: '2026-03-20T11:00:00Z',
  },
  {
    id: 'tourist-005',
    name: 'Vikram Patel',
    email: 'vikram@example.com',
    touristId: 'TH-J2R8E-VM3W',
    status: 'safe',
    safetyScore: 95,
    isTracking: true,
    language: 'gu',
    currentLocation: { lat: 25.3176, lng: 82.9739 }, // Varanasi
    lastLocationUpdate: new Date(Date.now() - 8 * 60000).toISOString(),
    emergencyContacts: [
      { name: 'Neha Patel', phone: '+91-9898989898', relation: 'Wife' },
    ],
    tripItinerary: {
      startDate: '2026-04-01',
      endDate: '2026-04-07',
      destinations: ['Varanasi', 'Allahabad'],
    },
    createdAt: '2026-04-01T06:00:00Z',
  },
  {
    id: 'tourist-006',
    name: 'John Smith',
    email: 'john@example.com',
    touristId: 'TH-N9U1F-BL5X',
    status: 'safe',
    safetyScore: 78,
    isTracking: true,
    language: 'en',
    currentLocation: { lat: 27.1751, lng: 78.0421 }, // Agra
    lastLocationUpdate: new Date(Date.now() - 15 * 60000).toISOString(),
    emergencyContacts: [
      { name: 'Jane Smith', phone: '+44-7700900000', relation: 'Wife' },
    ],
    tripItinerary: {
      startDate: '2026-03-30',
      endDate: '2026-04-12',
      destinations: ['Delhi', 'Agra', 'Varanasi'],
    },
    createdAt: '2026-03-30T09:00:00Z',
  },
];

const DEMO_ALERTS = [
  {
    id: 'alert-001',
    userId: 'tourist-004',
    userName: 'Maria Garcia',
    type: 'sos',
    status: 'active',
    details: 'SOS triggered by Maria Garcia - Lost in unfamiliar area',
    locationData: { lat: 19.0760, lng: 72.8777 },
    timestamp: new Date(Date.now() - 10 * 60000).toISOString(),
    notifiedContacts: ['+34-612345678', '+91-11-23793201'],
    riskLevel: 10,
  },
  {
    id: 'alert-002',
    userId: 'tourist-002',
    userName: 'Emily Johnson',
    type: 'anomaly_inactivity',
    status: 'active',
    details: 'No movement detected for 35 minutes near Jaipur Pink City',
    locationData: { lat: 26.9239, lng: 75.8267 },
    timestamp: new Date(Date.now() - 35 * 60000).toISOString(),
    notifiedContacts: [],
    riskLevel: 6,
  },
  {
    id: 'alert-003',
    userId: 'tourist-002',
    userName: 'Emily Johnson',
    type: 'geofence',
    status: 'active',
    details: 'Entered risk zone: Jaipur Pink City Night Zone',
    locationData: { lat: 26.9239, lng: 75.8267 },
    timestamp: new Date(Date.now() - 45 * 60000).toISOString(),
    notifiedContacts: [],
    riskLevel: 7,
  },
  {
    id: 'alert-004',
    userId: 'tourist-001',
    userName: 'Rahul Sharma',
    type: 'geofence',
    status: 'resolved',
    details: 'Entered risk zone: Old Delhi Chandni Chowk',
    locationData: { lat: 28.6507, lng: 77.2334 },
    timestamp: new Date(Date.now() - 120 * 60000).toISOString(),
    notifiedContacts: ['+91-9876543210'],
    riskLevel: 6,
    resolvedAt: new Date(Date.now() - 60 * 60000).toISOString(),
  },
];

const DEMO_RISK_ZONES = [
  { id: 'zone-001', name: 'Old Delhi Chandni Chowk', type: 'high_crowd', center: { lat: 28.6507, lng: 77.2334 }, radius: 800, riskLevel: 6, description: 'Extremely crowded area' },
  { id: 'zone-002', name: 'Jaipur Pink City Night', type: 'high_crime', center: { lat: 26.9239, lng: 75.8267 }, radius: 500, riskLevel: 7, description: 'Higher crime rate after dark' },
  { id: 'zone-003', name: 'Goa Anjuna Beach', type: 'high_crime', center: { lat: 15.5739, lng: 73.7413 }, radius: 600, riskLevel: 5, description: 'Tourist scams reported' },
  { id: 'zone-004', name: 'Mumbai Dharavi', type: 'restricted', center: { lat: 19.0430, lng: 72.8567 }, radius: 1000, riskLevel: 8, description: 'Restricted area' },
  { id: 'zone-005', name: 'Varanasi Ghats Night', type: 'natural_hazard', center: { lat: 25.3176, lng: 83.0068 }, radius: 400, riskLevel: 6, description: 'Slippery ghats at night' },
  { id: 'zone-006', name: 'Manali Rohtang Pass', type: 'natural_hazard', center: { lat: 32.3716, lng: 77.2480 }, radius: 2000, riskLevel: 9, description: 'Extreme weather, landslides' },
];

// Simulate real-time by adding new alerts periodically
let alertCounter = DEMO_ALERTS.length;

class DemoDataService {
  constructor() {
    this.tourists = [...DEMO_TOURISTS];
    this.alerts = [...DEMO_ALERTS];
    this.riskZones = [...DEMO_RISK_ZONES];
    this.listeners = new Map();
  }

  // Tourist Operations
  getTourists() {
    return [...this.tourists];
  }

  getTourist(id) {
    return this.tourists.find(t => t.id === id) || null;
  }

  // Alert Operations
  getAlerts(statusFilter = null) {
    let alerts = [...this.alerts];
    if (statusFilter) {
      alerts = alerts.filter(a => a.status === statusFilter);
    }
    return alerts.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }

  getActiveAlerts() {
    return this.getAlerts('active');
  }

  resolveAlert(alertId) {
    const alert = this.alerts.find(a => a.id === alertId);
    if (alert) {
      alert.status = 'resolved';
      alert.resolvedAt = new Date().toISOString();
      // If no more active alerts for this user, mark them safe
      const userAlerts = this.alerts.filter(a => a.userId === alert.userId && a.status === 'active');
      if (userAlerts.length === 0) {
        const tourist = this.tourists.find(t => t.id === alert.userId);
        if (tourist) {
          tourist.status = 'safe';
          tourist.safetyScore = Math.min(100, (tourist.safetyScore || 50) + 20);
        }
      }
      this._notifyListeners('alerts');
    }
    return { success: true };
  }

  // SOS Simulation
  triggerSOS(userId, location, message) {
    alertCounter++;
    const tourist = this.tourists.find(t => t.id === userId);
    const newAlert = {
      id: `alert-${String(alertCounter).padStart(3, '0')}`,
      userId,
      userName: tourist?.name || 'Unknown',
      type: 'sos',
      status: 'active',
      details: message || `SOS triggered by ${tourist?.name}`,
      locationData: location,
      timestamp: new Date().toISOString(),
      notifiedContacts: tourist?.emergencyContacts?.map(c => c.phone) || [],
      riskLevel: 10,
    };
    this.alerts.unshift(newAlert);
    
    if (tourist) {
      tourist.status = 'emergency';
      tourist.safetyScore = Math.max(0, tourist.safetyScore - 40);
    }

    this._notifyListeners('alerts');
    console.log('📱 [DEMO SOS] Alert created:', newAlert);
    console.log('📱 [SIMULATED SMS] Would send to:', newAlert.notifiedContacts);
    return { success: true, alertId: newAlert.id, smsSimulated: true, notifiedCount: newAlert.notifiedContacts.length };
  }

  // Risk Zones
  getRiskZones() {
    return [...this.riskZones];
  }

  // Statistics
  getStats() {
    const total = this.tourists.length;
    const atRisk = this.tourists.filter(t => t.status === 'at_risk').length;
    const emergency = this.tourists.filter(t => t.status === 'emergency').length;
    const safe = this.tourists.filter(t => t.status === 'safe').length;
    const activeAlerts = this.alerts.filter(a => a.status === 'active').length;
    const avgScore = Math.round(this.tourists.reduce((sum, t) => sum + (t.safetyScore || 0), 0) / total);

    return { total, atRisk, emergency, safe, activeAlerts, avgScore };
  }

  // Simple pub/sub for demo "real-time" updates
  subscribe(channel, callback) {
    if (!this.listeners.has(channel)) {
      this.listeners.set(channel, new Set());
    }
    this.listeners.get(channel).add(callback);
    return () => this.listeners.get(channel)?.delete(callback);
  }

  _notifyListeners(channel) {
    this.listeners.get(channel)?.forEach(cb => cb());
  }

  // Generate e-FIR data (for PDF generation on client side)
  getEFIRData(alertId) {
    const alert = this.alerts.find(a => a.id === alertId);
    if (!alert) return null;
    const tourist = this.tourists.find(t => t.id === alert.userId);
    return { alert, tourist };
  }
}

// Singleton instance
export const demoData = new DemoDataService();
export default demoData;
