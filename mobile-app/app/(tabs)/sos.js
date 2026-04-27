const { collection, addDoc, serverTimestamp } = require('firebase/firestore');
import { View, Text, TouchableOpacity, StyleSheet, Alert, Animated, Vibration } from 'react-native';
import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useLocation } from '../../contexts/LocationContext';
import { IS_DEMO_MODE, db, functions } from '../../config/firebase';
import * as SMS from 'expo-sms';

export default function SOSScreen() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { currentLocation, getCurrentLocation } = useLocation();

  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [result, setResult] = useState(null);

  const pulseAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0.3)).current;

  // Continuous pulse animation
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.08, duration: 1200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 1200, useNativeDriver: true }),
      ])
    );
    const glow = Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 0.6, duration: 1200, useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.3, duration: 1200, useNativeDriver: true }),
      ])
    );
    pulse.start();
    glow.start();
    return () => { pulse.stop(); glow.stop(); };
  }, []);

  const handleSOS = async () => {
    Alert.alert(
      '🚨 Confirm Emergency',
      'This will alert your emergency contacts and authorities. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'SEND SOS', style: 'destructive', onPress: executeSOS },
      ]
    );
  };

  const executeSOS = async () => {
    setSending(true);
    setSent(false);
    Vibration.vibrate([0, 200, 100, 200, 100, 400]);

    try {
      // 1. Get fresh location
      const location = await getCurrentLocation();
      const loc = location || currentLocation || { lat: 28.6139, lng: 77.2090 };

      if (IS_DEMO_MODE) {
        // Demo mode: simulate SOS
        console.log('🚨 [DEMO SOS] Triggered!');
        console.log('📍 Location:', loc);
        console.log('📱 [SIMULATED SMS] Would notify:');
        (user?.emergencyContacts || []).forEach(c => {
          console.log(`  → ${c.name}: ${c.phone}`);
        });
        console.log('📋 Alert saved to local state');

        setResult({
          success: true,
          smsSimulated: true,
          notifiedCount: user?.emergencyContacts?.length || 0,
          alertId: 'DEMO-' + Date.now(),
        });
      } else {
          // Live mode: Direct Twilio call
          const { collection, addDoc, serverTimestamp } = require('firebase/firestore');
          const alertRef = await addDoc(collection(db, 'alerts'), {
            userId: user?.uid,
            userName: user?.displayName,
            email: user?.email,
            type: 'sos',
            status: 'active',
            location: loc,
            emergencyContacts: user?.emergencyContacts || [],
            message: '🚨 SOS Triggered! Immediate help needed.',
            createdAt: serverTimestamp(),
          });
          
          // FIRE NATIVE SMS (Bypasses Twilio & Indian Carrier Blocks)
          const mapLink = `https://maps.google.com/?q=${loc.lat},${loc.lng}`;
          const numbers = (user?.emergencyContacts || []).map(c => c.phone).filter(Boolean);
          const message = `🚨 TOURHELP SOS ALERT 🚨\n${user?.displayName || 'Tourist'} has pressed the PANIC button and needs immediate help!\nLive Location: ${mapLink}`;
          
          if (numbers.length > 0) {
            const isAvailable = await SMS.isAvailableAsync();
            if (isAvailable) {
              await SMS.sendSMSAsync(numbers, message);
            } else {
              Alert.alert('SMS Unavailable', 'Your device does not support native SMS.');
            }
          }
          
          setResult({ success: true, alertId: alertRef.id, smsSimulated: false, notifiedCount: numbers.length });
        }
      }

      setSent(true);
      Vibration.vibrate(500);
      Alert.alert('✅ SOS Sent!', t('sosConfirm'));

    } catch (err) {
      console.error('SOS Error:', err);
      Alert.alert('❌ Error', t('sosFailed') + '\n' + err.message);
    }

    setSending(false);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🚨 Emergency SOS</Text>
        <Text style={styles.headerSub}>{t('sosMessage')}</Text>
      </View>

      {/* SOS Button */}
      <View style={styles.buttonContainer}>
        <Animated.View style={[styles.outerRing, { opacity: glowAnim }]} />
        <Animated.View style={[styles.middleRing, { transform: [{ scale: pulseAnim }] }]} />
        <TouchableOpacity
          style={[styles.sosButton, sending && styles.sosButtonSending]}
          onPress={handleSOS}
          disabled={sending}
          activeOpacity={0.7}
        >
          {sending ? (
            <View>
              <Text style={styles.sosButtonText}>📡</Text>
              <Text style={styles.sosButtonLabel}>SENDING...</Text>
            </View>
          ) : sent ? (
            <View>
              <Text style={styles.sosButtonText}>✅</Text>
              <Text style={styles.sosButtonLabel}>SENT</Text>
            </View>
          ) : (
            <View>
              <Text style={styles.sosButtonText}>SOS</Text>
              <Text style={styles.sosButtonLabel}>TAP FOR HELP</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Result info */}
      {result && (
        <View style={styles.resultCard}>
          <Text style={styles.resultTitle}>
            {result.success ? '✅ Alert Sent Successfully' : '❌ Alert Failed'}
          </Text>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Alert ID:</Text>
            <Text style={styles.resultValue}>{result.alertId}</Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>Contacts Notified:</Text>
            <Text style={styles.resultValue}>{result.notifiedCount || 0}</Text>
          </View>
          <View style={styles.resultRow}>
            <Text style={styles.resultLabel}>SMS Mode:</Text>
            <Text style={[styles.resultValue, { color: result.smsSimulated ? '#f59e0b' : '#10b981' }]}>
              {result.smsSimulated ? '📱 Simulated' : '✉️ Real SMS'}
            </Text>
          </View>
          {currentLocation && (
            <View style={styles.resultRow}>
              <Text style={styles.resultLabel}>Location:</Text>
              <Text style={styles.resultValue}>
                {currentLocation.lat.toFixed(4)}, {currentLocation.lng.toFixed(4)}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Instructions */}
      <View style={styles.instructions}>
        <Text style={styles.instructionTitle}>What happens when you press SOS:</Text>
        <Text style={styles.instructionItem}>📍 Your GPS location is captured</Text>
        <Text style={styles.instructionItem}>📱 SMS sent to emergency contacts</Text>
        <Text style={styles.instructionItem}>🔔 Admin dashboard is notified</Text>
        <Text style={styles.instructionItem}>📋 Alert saved to database</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0e1a', padding: 20, paddingTop: 60 },
  header: { alignItems: 'center', marginBottom: 32 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#f1f5f9' },
  headerSub: { fontSize: 14, color: '#94a3b8', marginTop: 4 },
  buttonContainer: { alignItems: 'center', justifyContent: 'center', marginBottom: 32 },
  outerRing: { position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 2, borderColor: 'rgba(239,68,68,0.3)' },
  middleRing: { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 2, borderColor: 'rgba(239,68,68,0.2)' },
  sosButton: {
    width: 160, height: 160, borderRadius: 80,
    backgroundColor: '#ef4444',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 12,
  },
  sosButtonSending: { backgroundColor: '#f59e0b' },
  sosButtonText: { fontSize: 36, fontWeight: '900', color: '#fff', textAlign: 'center' },
  sosButtonLabel: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.8)', marginTop: 4, textAlign: 'center', letterSpacing: 1 },
  resultCard: { backgroundColor: 'rgba(17,24,39,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 18, marginBottom: 20 },
  resultTitle: { fontSize: 15, fontWeight: '700', color: '#f1f5f9', marginBottom: 12 },
  resultRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 },
  resultLabel: { fontSize: 13, color: '#64748b' },
  resultValue: { fontSize: 13, color: '#f1f5f9', fontWeight: '600' },
  instructions: { backgroundColor: 'rgba(17,24,39,0.8)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)', borderRadius: 16, padding: 18 },
  instructionTitle: { fontSize: 13, fontWeight: '700', color: '#94a3b8', marginBottom: 10 },
  instructionItem: { fontSize: 13, color: '#64748b', paddingVertical: 4 },
});
