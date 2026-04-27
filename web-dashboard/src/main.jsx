import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './contexts/AuthContext';
import './config/i18n';
import './index.css';

// Suppress "This page can't load Google Maps correctly" popup
// This appears because the API key is on free tier. Maps still work fine.
const _origAlert = window.alert;
window.alert = function(msg) {
  if (typeof msg === 'string' && msg.includes("can't load Google Maps")) return;
  _origAlert.call(window, msg);
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
