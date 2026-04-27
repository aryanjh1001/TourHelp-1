# TourHelp – Smart Tourist Safety Monitoring System

## 🏗️ Structure
```
tourhelp/
├── web-dashboard/     → React (Vite) — Admin + Police dashboards
├── mobile-app/        → React Native (Expo) — Tourist app
├── backend/           → Firebase Cloud Functions
└── README.md
```

## ✨ Features
| Feature | Description |
|---------|-------------|
| 🔐 Auth | Google, Email/Password, Demo mode |
| 🖥️ Admin Dashboard | Stats, map, alerts, tourist management, e-FIR |
| 🚔 Police Dashboard | Case management, priority alerts, case notes |
| 📱 Mobile App | Safety score, SOS button, map, settings |
| 🚨 SOS | Emergency SMS (Twilio) + push + admin alert |
| 🤖 Anomaly Detection | Inactivity, route deviation, signal loss |
| 🗺️ Geofencing | Risk zone alerts |
| 📄 e-FIR | PDF incident reports |
| 🌍 i18n | 10 Indian languages |

## 🔥 Dual Mode
- **Demo** (no API keys): Full offline with mock data
- **Live** (with keys): Real Firebase + Maps + Twilio

## ⚙️ Quick Start

### Web Dashboard
```bash
cd web-dashboard
npm install
npm run dev          # http://localhost:3000
```
For live mode: copy `.env.example` → `.env`, fill in Firebase + Maps keys.

### Mobile App
```bash
cd mobile-app
npm install
npx expo start       # Scan QR with Expo Go
```

### Backend
```bash
cd backend/functions
npm install
firebase deploy --only functions
```
Set Twilio: `firebase functions:config:set twilio.account_sid="..." twilio.auth_token="..." twilio.phone_number="..."`

## 📊 Firestore Schema
```
users/{uid}     → name, email, touristId, status, safetyScore, emergencyContacts, tripItinerary
alerts/{id}     → userId, type(sos/geofence/anomaly), status, location, details, timestamp
riskZones/{id}  → name, center, radius, riskLevel
admins/{uid}    → email, role, createdAt
```

## 🌍 Languages
English, Hindi, Telugu, Tamil, Bengali, Marathi, Kannada, Malayalam, Gujarati, Punjabi
