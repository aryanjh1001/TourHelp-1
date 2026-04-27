import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../config/i18n';

const RELATIONSHIPS = [
  'Spouse', 'Father', 'Mother', 'Parent', 'Brother', 'Sister', 'Sibling',
  'Son', 'Daughter', 'Uncle', 'Aunt', 'Cousin',
  'Grandfather', 'Grandmother', 'Friend', 'Colleague',
  'Guardian', 'Embassy', 'Hotel', 'Tour Guide', 'Other',
];

const NATIONALITIES = [
  'Indian', 'American', 'British', 'Canadian', 'Australian',
  'French', 'German', 'Japanese', 'Chinese', 'Other'
];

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

export default function Login() {
  const { loginWithGoogle, loginWithEmail, registerTourist, error: authError, role, setRole } = useAuth();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();

  // Login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Tourist tab: 'login' or 'register'
  const [touristTab, setTouristTab] = useState('login');

  // Registration state
  const [reg, setReg] = useState({
    firstName: '', lastName: '', email: '', password: '',
    phoneCode: '+91', phone: '', nationality: '', idNumber: '',
    contactName: '', contactPhoneCode: '+91', contactPhone: '', contactRelation: '',
  });
  const [regSuccess, setRegSuccess] = useState(null);

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError('');
    try {
      await loginWithGoogle();
      navigate(role === 'police' ? '/police' : role === 'tourist' ? '/tourist-portal' : '/');
    } catch (err) {
      setError(err.message || 'Google login failed');
    }
    setLoading(false);
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please enter email and password');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await loginWithEmail(email, password);
      navigate(role === 'police' ? '/police' : role === 'tourist' ? '/tourist-portal' : '/');
    } catch (err) {
      setError(err.message || 'Login failed');
    }
    setLoading(false);
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    if (!reg.firstName || !reg.lastName || !reg.email || !reg.password || !reg.phone || !reg.contactName || !reg.contactPhone) {
      setError('Please fill in all required fields');
      return;
    }
    
    // Validations
    if (!/^\d{10}$/.test(reg.phone.replace(/\D/g, ''))) {
      setError('Phone number must be exactly 10 digits');
      return;
    }
    
    if (reg.nationality === 'Indian' && reg.idNumber && !/^\d{12}$/.test(reg.idNumber.replace(/\D/g, ''))) {
      setError('Aadhaar number must be exactly 12 digits');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const regData = {
        ...reg,
        phone: `${reg.phoneCode} ${reg.phone.trim()}`,
        contactPhone: `${reg.contactPhoneCode} ${reg.contactPhone.trim()}`
      };
      const result = await registerTourist(regData);
      setRegSuccess({
        touristId: result.touristId,
        name: result.name,
      });
      // Auto-navigate after short delay
      setTimeout(() => {
        navigate('/tourist-portal');
      }, 2000);
    } catch (err) {
      setError(err.message || 'Registration failed');
    }
    setLoading(false);
  };

  const updateReg = (field, value) => setReg(prev => ({ ...prev, [field]: value }));

  // Shared styles
  const inputStyle = {
    width: '100%', padding: '11px 14px', borderRadius: '8px', fontSize: '14px',
    background: 'var(--color-bg-glass)', border: '1px solid var(--color-border)',
    color: 'var(--color-text-primary)', transition: 'border-color 0.2s',
    outline: 'none',
  };

  const labelStyle = {
    display: 'block', fontSize: '13px', fontWeight: 600,
    color: 'var(--color-text-secondary)', marginBottom: '5px',
  };

  return (
    <div className="login-page">
      <div className="login-card" style={{ maxWidth: role === 'tourist' && touristTab === 'register' ? '520px' : undefined }}>
        {/* Language selector */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '16px' }}>
          <select
            className="language-select"
            value={i18n.language}
            onChange={(e) => i18n.changeLanguage(e.target.value)}
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeName}
              </option>
            ))}
          </select>
        </div>

        {/* Logo */}
        <div className="login-logo">
          <div className="login-logo-icon">🛡️</div>
          <h1>{t('appName')}</h1>
          <p>{role === 'tourist' ? 'Tourist Portal' : t('adminDashboard')}</p>
        </div>



        {/* Role Selector */}
        <div style={{
          display: 'flex', gap: '6px', marginBottom: '20px',
          background: 'rgba(255,255,255,0.04)', borderRadius: '10px', padding: '4px',
        }}>
          <button
            type="button"
            onClick={() => { setRole('tourist'); setError(''); }}
            style={{
              flex: 1, padding: '10px', borderRadius: '8px', border: 'none', cursor: 'pointer',
              fontWeight: 700, fontSize: '12px', transition: 'all 0.2s',
              background: role === 'tourist' ? 'linear-gradient(135deg, #059669, #10b981)' : 'transparent',
              color: role === 'tourist' ? 'white' : '#94a3b8',
            }}
          >
            🧳 Tourist Portal
          </button>
          <button
            type="button"
            onClick={() => { setRole('admin'); setError(''); }}
            style={{
              flex: 1, padding: '10px', borderRadius: '8px', border: 'none', cursor: 'pointer',
              fontWeight: 700, fontSize: '12px', transition: 'all 0.2s',
              background: role === 'admin' ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
              color: role === 'admin' ? 'white' : '#94a3b8',
            }}
          >
            🛡️ Admin
          </button>
        </div>

        {/* ===== TOURIST PORTAL: Login / Register Tabs ===== */}
        {role === 'tourist' && (
          <>
            {/* Tab Toggle */}
            <div style={{
              display: 'flex', marginBottom: '20px',
              background: 'rgba(255,255,255,0.04)', borderRadius: '12px', padding: '4px',
              border: '1px solid var(--color-border)',
            }}>
              <button
                type="button"
                onClick={() => { setTouristTab('login'); setError(''); }}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                  fontWeight: 700, fontSize: '14px', transition: 'all 0.25s',
                  background: touristTab === 'login' ? 'linear-gradient(135deg, #059669, #10b981)' : 'transparent',
                  color: touristTab === 'login' ? 'white' : '#94a3b8',
                }}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => { setTouristTab('register'); setError(''); setRegSuccess(null); }}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px', border: 'none', cursor: 'pointer',
                  fontWeight: 700, fontSize: '14px', transition: 'all 0.25s',
                  background: touristTab === 'register' ? 'linear-gradient(135deg, #059669, #10b981)' : 'transparent',
                  color: touristTab === 'register' ? 'white' : '#94a3b8',
                }}
              >
                Register
              </button>
            </div>

            {/* Error message */}
            {(error || authError) && (
              <div className="login-error">{error || authError}</div>
            )}

            {/* Registration Success */}
            {regSuccess && (
              <div style={{
                padding: '20px', borderRadius: '12px', textAlign: 'center',
                background: 'rgba(16,185,129,0.08)', border: '1px solid rgba(16,185,129,0.3)',
                marginBottom: '16px',
              }}>
                <div style={{ fontSize: '36px', marginBottom: '8px' }}>✅</div>
                <div style={{ fontWeight: 800, fontSize: '18px', color: 'var(--color-success)', marginBottom: '4px' }}>
                  Registration Successful!
                </div>
                <div style={{ fontSize: '13px', color: 'var(--color-text-secondary)', marginBottom: '12px' }}>
                  Welcome, {regSuccess.name}
                </div>
                <div style={{
                  display: 'inline-block', padding: '8px 20px', borderRadius: '8px',
                  background: 'var(--color-bg-primary)', border: '1px solid var(--color-border)',
                  fontFamily: 'monospace', fontSize: '16px', fontWeight: 800, letterSpacing: '2px',
                }}>
                  {regSuccess.touristId}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', marginTop: '12px' }}>
                  Redirecting to your dashboard...
                </div>
              </div>
            )}

            {/* ===== LOGIN TAB ===== */}
            {touristTab === 'login' && !regSuccess && (
              <>
                {/* Google Sign-In */}
                <button
                  className="btn-google"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  id="google-signin-btn"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  {loading ? 'Signing in...' : t('signInGoogle')}
                </button>

                <div className="login-divider">or</div>

                <form className="login-form" onSubmit={handleEmailLogin}>
                  <div className="form-group">
                    <label htmlFor="email-input">{t('email')}</label>
                    <input
                      id="email-input"
                      type="email"
                      className="form-input"
                      placeholder="tourist@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="password-input">{t('password')}</label>
                    <input
                      id="password-input"
                      type="password"
                      className="form-input"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn btn-primary btn-lg"
                    disabled={loading}
                    id="email-signin-btn"
                    style={{
                      width: '100%', marginTop: '8px',
                      background: 'linear-gradient(135deg, #059669, #10b981)',
                    }}
                  >
                    {loading ? 'Signing in...' : '🧳 Enter as Tourist'}
                  </button>
                </form>

                <div style={{
                  textAlign: 'center', marginTop: '16px', fontSize: '13px',
                  color: 'var(--color-text-secondary)',
                }}>
                  New tourist?{' '}
                  <button
                    type="button"
                    onClick={() => { setTouristTab('register'); setError(''); }}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--color-accent)', fontWeight: 700, fontSize: '13px',
                      textDecoration: 'underline',
                    }}
                  >
                    Create Digital Tourist ID →
                  </button>
                </div>
              </>
            )}

            {/* ===== REGISTER TAB ===== */}
            {touristTab === 'register' && !regSuccess && (
              <form onSubmit={handleRegister}>
                <div style={{
                  fontSize: '16px', fontWeight: 700, marginBottom: '16px',
                  color: 'var(--color-text-primary)',
                }}>
                  🪪 Create Digital Tourist ID
                </div>

                {/* Name row */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div>
                    <label style={labelStyle}>First Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                    <input
                      style={inputStyle}
                      placeholder="First Name"
                      value={reg.firstName}
                      onChange={e => updateReg('firstName', e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label style={labelStyle}>Last Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                    <input
                      style={inputStyle}
                      placeholder="Last Name"
                      value={reg.lastName}
                      onChange={e => updateReg('lastName', e.target.value)}
                      required
                    />
                  </div>
                </div>

                {/* Email */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Email <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <input
                    type="email"
                    style={inputStyle}
                    placeholder="your.email@example.com"
                    value={reg.email}
                    onChange={e => updateReg('email', e.target.value)}
                    required
                  />
                </div>

                {/* Password */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Password <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <input
                    type="password"
                    style={inputStyle}
                    placeholder="Create a password"
                    value={reg.password}
                    onChange={e => updateReg('password', e.target.value)}
                    required
                  />
                </div>

                {/* Phone */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Phone Number <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={reg.phoneCode}
                      onChange={e => updateReg('phoneCode', e.target.value)}
                      style={{ ...inputStyle, width: '100px', cursor: 'pointer', appearance: 'auto', padding: '11px 8px' }}
                    >
                      {COUNTRY_CODES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </select>
                    <input
                      type="tel"
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="Enter numbers only"
                      value={reg.phone}
                      onChange={e => updateReg('phone', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </div>
                </div>

                {/* Nationality */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Nationality</label>
                  <select
                    style={{ ...inputStyle, cursor: 'pointer', appearance: 'auto' }}
                    value={reg.nationality}
                    onChange={e => updateReg('nationality', e.target.value)}
                  >
                    <option value="">Select nationality</option>
                    {NATIONALITIES.map(n => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </div>

                {/* ID Number */}
                <div style={{ marginBottom: '20px' }}>
                  <label style={labelStyle}>
                    {reg.nationality === 'Indian' ? 'Aadhaar Number (12 digits)' : 'ID Number (Passport/ID)'}
                  </label>
                  <input
                    style={inputStyle}
                    placeholder={reg.nationality === 'Indian' ? "XXXX XXXX XXXX" : "Document Number"}
                    value={reg.idNumber}
                    onChange={e => updateReg('idNumber', e.target.value)}
                  />
                </div>

                {/* Divider */}
                <div style={{
                  borderTop: '1px solid var(--color-border)', margin: '0 0 16px 0',
                  paddingTop: '16px',
                }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--color-accent)', marginBottom: '14px' }}>
                    📞 Emergency Contact <span style={{ color: 'var(--color-danger)' }}>*</span>
                  </div>
                </div>

                {/* Contact Name */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Contact Name <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <input
                    style={inputStyle}
                    placeholder="Emergency contact name"
                    value={reg.contactName}
                    onChange={e => updateReg('contactName', e.target.value)}
                    required
                  />
                </div>

                {/* Contact Phone */}
                <div style={{ marginBottom: '14px' }}>
                  <label style={labelStyle}>Contact Phone <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <select
                      value={reg.contactPhoneCode}
                      onChange={e => updateReg('contactPhoneCode', e.target.value)}
                      style={{ ...inputStyle, width: '100px', cursor: 'pointer', appearance: 'auto', padding: '11px 8px' }}
                    >
                      {COUNTRY_CODES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
                    </select>
                    <input
                      type="tel"
                      style={{ ...inputStyle, flex: 1 }}
                      placeholder="Enter numbers only"
                      value={reg.contactPhone}
                      onChange={e => updateReg('contactPhone', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                  </div>
                </div>

                {/* Relationship Dropdown */}
                <div style={{ marginBottom: '20px' }}>
                  <label style={labelStyle}>Relationship</label>
                  <select
                    value={reg.contactRelation}
                    onChange={e => updateReg('contactRelation', e.target.value)}
                    style={{
                      ...inputStyle,
                      cursor: 'pointer',
                      appearance: 'auto',
                    }}
                  >
                    <option value="">Select relationship</option>
                    {RELATIONSHIPS.map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </div>

                {/* Google Sign-Up */}
                <button
                  type="button"
                  className="btn-google"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  style={{ marginBottom: '12px' }}
                >
                  <svg width="20" height="20" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  Register with Google
                </button>

                <div className="login-divider">or</div>

                {/* Submit */}
                <button
                  type="submit"
                  className="btn btn-primary btn-lg"
                  disabled={loading}
                  style={{
                    width: '100%', marginTop: '4px',
                    background: 'linear-gradient(135deg, #059669, #10b981)',
                    fontSize: '15px', padding: '14px',
                  }}
                >
                  {loading ? 'Registering...' : '🪪 Register & Generate Digital ID'}
                </button>

                <div style={{
                  textAlign: 'center', marginTop: '16px', fontSize: '13px',
                  color: 'var(--color-text-secondary)',
                }}>
                  Already registered?{' '}
                  <button
                    type="button"
                    onClick={() => { setTouristTab('login'); setError(''); }}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: 'var(--color-accent)', fontWeight: 700, fontSize: '13px',
                      textDecoration: 'underline',
                    }}
                  >
                    Sign in instead →
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {/* ===== ADMIN / POLICE LOGIN (unchanged) ===== */}
        {role !== 'tourist' && (
          <>
            {/* Error message */}
            {(error || authError) && (
              <div className="login-error">{error || authError}</div>
            )}

            {/* Google Sign-In */}
            <button
              className="btn-google"
              onClick={handleGoogleLogin}
              disabled={loading}
              id="google-signin-btn"
            >
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              {loading ? 'Signing in...' : t('signInGoogle')}
            </button>

            <div className="login-divider">or</div>

            {/* Email/Password Login */}
            <form className="login-form" onSubmit={handleEmailLogin}>
              <div className="form-group">
                <label htmlFor="email-input">{t('email')}</label>
                <input
                  id="email-input"
                  type="email"
                  className="form-input"
                  placeholder={role === 'police' ? 'officer@police.gov' : 'admin@tourhelp.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label htmlFor="password-input">{t('password')}</label>
                <input
                  id="password-input"
                  type="password"
                  className="form-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={loading}
                id="email-signin-btn"
                style={{
                  width: '100%', marginTop: '8px',
                  background: role === 'police' ? 'linear-gradient(135deg, #1e40af, #3b82f6)' : undefined,
                }}
              >
                {loading ? 'Signing in...' : role === 'police' ? '🚔 Sign in as Police' : t('signInEmail')}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
