import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../config/firebase";
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Switch, TextInput, Alert } from 'react-native';
import { useState } from 'react';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLocation } from '../../contexts/LocationContext';
import { LANGUAGES } from '../../config/i18n';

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

export default function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const { user, logout, updateProfile, IS_DEMO_MODE } = useAuth();
  const { isTracking, toggleTracking } = useLocation();
  const router = useRouter();

  const [showEditor, setShowEditor] = useState(false);
  const [name, setName] = useState(user?.name || user?.displayName || '');
  const [profileCode, setProfileCode] = useState(() => {
    if (user?.phone?.startsWith('+')) {
      const parts = user.phone.split(' ');
      if (parts.length > 1) return parts[0];
    }
    return '+91';
  });
  const [phone, setPhone] = useState(() => {
    if (user?.phone?.startsWith('+')) {
      const parts = user.phone.split(' ');
      if (parts.length > 1) return parts.slice(1).join(' ');
      return user.phone.replace('+91', '');
    }
    return user?.phone || '';
  });
  const [aadhaar, setAadhaar] = useState('');
  const [passport, setPassport] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactCode, setContactCode] = useState('+91');
  const [contactPhone, setContactPhone] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [showLangPicker, setShowLangPicker] = useState(false);
  const [showProfileCodePicker, setShowProfileCodePicker] = useState(false);
  const [showContactCodePicker, setShowContactCodePicker] = useState(false);

  const handleSaveProfile = async () => {
    if (!name) {
      Alert.alert('Error', 'Name is required');
      return;
    }

    const profileData = {
      name,
      phone: `${profileCode} ${phone.trim()}`,
      language: i18n.language,
    };

    // Encrypt sensitive data (simulate)
    if (aadhaar) {
      try {
        const CryptoJS = require('crypto-js');
        profileData.aadhaar = CryptoJS.AES.encrypt(aadhaar, 'tourhelp-secret-key').toString();
      } catch (e) {
        profileData.aadhaar = '***encrypted***';
      }
    }
    if (passport) {
      try {
        const CryptoJS = require('crypto-js');
        profileData.passport = CryptoJS.AES.encrypt(passport, 'tourhelp-secret-key').toString();
      } catch (e) {
        profileData.passport = '***encrypted***';
      }
    }

    await updateProfile(profileData);
    Alert.alert('✅ Success', t('profileSaved'));
    setShowEditor(false);
  };

  const handleAddContact = async () => {
    console.log("🔥 Add Contact Clicked");
    if (!contactName || !contactPhone) {
      Alert.alert('Error', 'Contact name and phone are required');
      return;
    }

    try {
      const currentContacts = user?.emergencyContacts || [];
      const newContacts = [
        ...currentContacts,
        {
          name: contactName,
          phone: `${contactCode} ${contactPhone.trim()}`,
          relation: contactRelation || 'Other'
        }
      ];

      // Use updateProfile from AuthContext to sync local state + Firestore
      await updateProfile({
        emergencyContacts: newContacts
      });

      // Clear input
      setContactName('');
      setContactPhone('');
      setContactCode('+91');
      setContactRelation('');

      Alert.alert('✅ Contact saved successfully!');

    } catch (err) {
      console.error(err);
      Alert.alert('Error saving contact');
    }
  };

  const handleLogout = () => {
    Alert.alert(
      t('logout'),
      'Are you sure you want to logout?',
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('logout'),
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/login');
          },
        },
      ]
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.headerTitle}>⚙️ {t('settings')}</Text>

      {/* Mode Badge */}
      <View style={[styles.modeBadge, { backgroundColor: IS_DEMO_MODE ? 'rgba(245,158,11,0.1)' : 'rgba(16,185,129,0.1)' }]}>
        <Text style={[styles.modeText, { color: IS_DEMO_MODE ? '#f59e0b' : '#10b981' }]}>
          {IS_DEMO_MODE ? '🔧 Demo Mode' : '🟢 Live Mode'}
        </Text>
      </View>

      {/* Profile Section */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>👤 {t('profile' in t ? 'profile' : 'name')}</Text>
        <View style={styles.profileRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(user?.name || user?.displayName || '?')[0].toUpperCase()}
            </Text>
          </View>
          <View>
            <Text style={styles.profileName}>{user?.name || user?.displayName || 'Tourist'}</Text>
            <Text style={styles.profileEmail}>{user?.email || ''}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => setShowEditor(!showEditor)}
        >
          <Text style={styles.editButtonText}>✏️ Edit Profile</Text>
        </TouchableOpacity>
      </View>

      {/* Profile Editor */}
      {showEditor && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📝 {t('completeProfile')}</Text>
          <TextInput style={styles.input} placeholder={t('name')} placeholderTextColor="#64748b" value={name} onChangeText={setName} />
          
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, zIndex: 10 }}>
            <TouchableOpacity 
              style={[styles.input, { paddingHorizontal: 10, marginBottom: 0 }]}
              onPress={() => setShowProfileCodePicker(!showProfileCodePicker)}
            >
              <Text style={{ color: '#f1f5f9' }}>{profileCode} ▼</Text>
            </TouchableOpacity>
            <TextInput 
              style={[styles.input, { flex: 1, marginBottom: 0 }]} 
              placeholder={t('phone')} 
              placeholderTextColor="#64748b" 
              value={phone} 
              onChangeText={(val) => setPhone(val.replace(/\D/g, ''))} 
              keyboardType="phone-pad" 
            />
          </View>
          {showProfileCodePicker && (
            <ScrollView style={styles.codePicker}>
              {COUNTRY_CODES.map(c => (
                <TouchableOpacity key={c.code} onPress={() => { setProfileCode(c.code); setShowProfileCodePicker(false); }}>
                  <Text style={styles.codeOption}>{c.code} ({c.country})</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <TextInput style={styles.input} placeholder={t('aadhaar') + ' (encrypted)'} placeholderTextColor="#64748b" value={aadhaar} onChangeText={setAadhaar} keyboardType="numeric" />
          <TextInput style={styles.input} placeholder={t('passport') + ' (encrypted)'} placeholderTextColor="#64748b" value={passport} onChangeText={setPassport} />
          <TouchableOpacity style={styles.saveButton} onPress={handleSaveProfile}>
            <Text style={styles.saveButtonText}>💾 {t('save')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Tourist ID */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🆔 {t('touristId')}</Text>
        <View style={styles.idBox}>
          <Text style={styles.idText}>{user?.touristId || 'TH-XXXX-XXXX'}</Text>
        </View>
        <Text style={styles.hint}>Hash-verified tamper-proof ID</Text>
      </View>

      {/* Tracking Toggle */}
      <View style={styles.card}>
        <View style={styles.toggleRow}>
          <View>
            <Text style={styles.toggleLabel}>📡 {t('tracking')}</Text>
            <Text style={styles.toggleHint}>{t('shareLocation')}</Text>
          </View>
          <Switch
            value={isTracking}
            onValueChange={toggleTracking}
            trackColor={{ false: '#333', true: 'rgba(99,102,241,0.4)' }}
            thumbColor={isTracking ? '#6366f1' : '#666'}
          />
        </View>
      </View>

      {/* Language */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🌐 {t('selectLanguage')}</Text>
        <TouchableOpacity
          style={styles.langSelector}
          onPress={() => setShowLangPicker(!showLangPicker)}
        >
          <Text style={styles.langText}>
            {LANGUAGES.find(l => l.code === i18n.language)?.nativeName || 'English'}
          </Text>
          <Text style={styles.langArrow}>{showLangPicker ? '▲' : '▼'}</Text>
        </TouchableOpacity>
        {showLangPicker && (
          <View style={styles.langList}>
            {LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang.code}
                style={[styles.langOption, i18n.language === lang.code && styles.langOptionActive]}
                onPress={() => { i18n.changeLanguage(lang.code); setShowLangPicker(false); }}
              >
                <Text style={[styles.langOptionText, i18n.language === lang.code && { color: '#6366f1' }]}>
                  {lang.nativeName} ({lang.name})
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </View>

      {/* Emergency Contacts */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📞 {t('emergencyContacts')}</Text>
        {(user?.emergencyContacts || []).map((c, i) => (
          <View key={i} style={styles.contactItem}>
            <Text style={styles.contactName}>{c.name}</Text>
            <Text style={styles.contactDetail}>{c.relation} • {c.phone}</Text>
          </View>
        ))}
        <View style={{ borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)', paddingTop: 12, marginTop: 8 }}>
          <Text style={styles.addTitle}>{t('addContact')}</Text>
          <TextInput style={styles.input} placeholder={t('contactName')} placeholderTextColor="#64748b" value={contactName} onChangeText={setContactName} />
          
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, zIndex: 10 }}>
            <TouchableOpacity 
              style={[styles.input, { paddingHorizontal: 10, marginBottom: 0 }]}
              onPress={() => setShowContactCodePicker(!showContactCodePicker)}
            >
              <Text style={{ color: '#f1f5f9' }}>{contactCode} ▼</Text>
            </TouchableOpacity>
            <TextInput 
              style={[styles.input, { flex: 1, marginBottom: 0 }]} 
              placeholder={t('contactPhone')} 
              placeholderTextColor="#64748b" 
              value={contactPhone} 
              onChangeText={(val) => setContactPhone(val.replace(/\D/g, ''))} 
              keyboardType="phone-pad" 
            />
          </View>
          {showContactCodePicker && (
            <ScrollView style={styles.codePicker}>
              {COUNTRY_CODES.map(c => (
                <TouchableOpacity key={c.code} onPress={() => { setContactCode(c.code); setShowContactCodePicker(false); }}>
                  <Text style={styles.codeOption}>{c.code} ({c.country})</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          )}

          <TextInput style={styles.input} placeholder={t('contactRelation')} placeholderTextColor="#64748b" value={contactRelation} onChangeText={setContactRelation} />
          <TouchableOpacity style={styles.addButton} onPress={handleAddContact}>
            <Text style={styles.addButtonText}>+ {t('addContact')}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Logout */}
      <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
        <Text style={styles.logoutText}>🚪 {t('logout')}</Text>
      </TouchableOpacity>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0e1a' },
  content: { padding: 20, paddingTop: 60, paddingBottom: 100 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#f1f5f9', marginBottom: 20 },
  modeBadge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, marginBottom: 20 },
  modeText: { fontSize: 13, fontWeight: '600' },
  card: { backgroundColor: 'rgba(17,24,39,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 18, marginBottom: 16 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#f1f5f9', marginBottom: 14 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  avatar: { width: 50, height: 50, borderRadius: 14, backgroundColor: '#6366f1', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#fff' },
  profileName: { fontSize: 16, fontWeight: '700', color: '#f1f5f9' },
  profileEmail: { fontSize: 13, color: '#64748b', marginTop: 2 },
  editButton: { backgroundColor: 'rgba(255,255,255,0.04)', padding: 10, borderRadius: 10, alignItems: 'center' },
  editButtonText: { color: '#6366f1', fontSize: 13, fontWeight: '600' },
  input: { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 10, padding: 12, color: '#f1f5f9', fontSize: 14, marginBottom: 10 },
  saveButton: { backgroundColor: '#6366f1', padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 4 },
  saveButtonText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  idBox: { backgroundColor: 'rgba(255,255,255,0.04)', padding: 14, borderRadius: 10, alignItems: 'center', marginBottom: 6 },
  idText: { fontSize: 20, fontWeight: '800', color: '#6366f1', letterSpacing: 2 },
  hint: { fontSize: 11, color: '#64748b', textAlign: 'center' },
  toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  toggleLabel: { fontSize: 15, fontWeight: '600', color: '#f1f5f9' },
  toggleHint: { fontSize: 12, color: '#64748b', marginTop: 2 },
  langSelector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', padding: 12, borderRadius: 10 },
  langText: { color: '#f1f5f9', fontSize: 14 },
  langArrow: { color: '#64748b', fontSize: 12 },
  langList: { marginTop: 8 },
  langOption: { padding: 10, borderRadius: 8 },
  langOptionActive: { backgroundColor: 'rgba(99,102,241,0.12)' },
  langOptionText: { color: '#94a3b8', fontSize: 14 },
  contactItem: { padding: 10, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 8, marginBottom: 8 },
  contactName: { fontSize: 14, fontWeight: '600', color: '#f1f5f9' },
  contactDetail: { fontSize: 12, color: '#64748b', marginTop: 2 },
  addTitle: { fontSize: 13, fontWeight: '600', color: '#94a3b8', marginBottom: 10 },
  addButton: { backgroundColor: 'rgba(99,102,241,0.12)', padding: 12, borderRadius: 10, alignItems: 'center', marginTop: 4 },
  addButtonText: { color: '#6366f1', fontWeight: '700', fontSize: 14 },
  logoutButton: { backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 10, borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.3)' },
  logoutText: { color: '#ef4444', fontWeight: '800', fontSize: 16 },
  codePicker: { maxHeight: 150, backgroundColor: 'rgba(17, 24, 39, 0.95)', borderRadius: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 12 },
  codeOption: { padding: 12, color: '#f1f5f9', fontSize: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' }
});
