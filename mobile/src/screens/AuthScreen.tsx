import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { COLORS, GRADIENTS } from '../theme/tokens';

export function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { login, register, serverUrl, updateServerUrl } = useAuth();

  const [mode, setMode] = useState<'login' | 'admin' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [password, setPassword] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [inviteCode, setInviteCode] = useState('');
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverInput, setServerInput] = useState(serverUrl);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async () => {
    setError('');
    setBusy(true);
    try {
      if (serverInput.trim() !== serverUrl) {
        await updateServerUrl(serverInput);
      }
      if (mode === 'login' || mode === 'admin') {
        await login(email.trim(), password, mode === 'admin');
      } else {
        await register({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          gender,
          age: 22,
          inviteCode: inviteCode.trim(),
        });
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <LinearGradient colors={GRADIENTS.emeraldBg} style={{ flex: 1 }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            { paddingTop: Math.max(insets.top, 20) + 20, paddingBottom: 40 },
          ]}
        >
          <View style={styles.brandBox}>
            <LinearGradient colors={GRADIENTS.goldCard} style={styles.logoBadge}>
              <Text style={styles.logoEmoji}>👑</Text>
            </LinearGradient>
            <Text style={styles.brandTitle}>AuraParty</Text>
            <Text style={styles.brandSub}>
              Live Chatrooms • Creator Gifting • Safe Social Games
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.modeTabs}>
              <TouchableOpacity
                onPress={() => {
                  setMode('login');
                  setError('');
                }}
                style={[styles.modeTab, mode === 'login' && styles.modeTabActive]}
              >
                <Text style={[styles.modeText, mode === 'login' && styles.modeTextActive]}>
                  Sign In
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMode('admin');
                  setError('');
                }}
                style={[styles.modeTab, mode === 'admin' && styles.modeTabActive]}
              >
                <Text style={[styles.modeText, mode === 'admin' && styles.modeTextActive]}>
                  Admin
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setMode('register');
                  setError('');
                }}
                style={[styles.modeTab, mode === 'register' && styles.modeTabActive]}
              >
                <Text style={[styles.modeText, mode === 'register' && styles.modeTextActive]}>
                  Sign Up
                </Text>
              </TouchableOpacity>
            </View>

            {mode === 'admin' ? (
              <View style={styles.adminBanner}>
                <Text style={styles.adminBannerText}>
                  🛡️ Admin Portal — Sign in with your ADMIN_EMAIL & ADMIN_PASSWORD configured in server `.env`.
                </Text>
              </View>
            ) : null}

            {mode === 'register' ? (
              <>
                <Text style={styles.label}>Display Name</Text>
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="Enter your name"
                  placeholderTextColor="#7ba592"
                  style={styles.input}
                />

                <Text style={styles.label}>Phone Number (for UPI / Cashfree)</Text>
                <TextInput
                  value={phone}
                  onChangeText={setPhone}
                  placeholder="+919876543210"
                  placeholderTextColor="#7ba592"
                  keyboardType="phone-pad"
                  style={styles.input}
                />

                <Text style={styles.label}>Gender</Text>
                <View style={styles.genderRow}>
                  {(['male', 'female', 'other'] as const).map((g) => (
                    <TouchableOpacity
                      key={g}
                      onPress={() => setGender(g)}
                      style={[styles.genderChip, gender === g && styles.genderChipActive]}
                    >
                      <Text
                        style={[
                          styles.genderText,
                          gender === g && { color: COLORS.textDark },
                        ]}
                      >
                        {g === 'male' ? '♂ Male' : g === 'female' ? '♀ Female' : '✦ Other'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            ) : null}

            <Text style={styles.label}>Email Address</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor="#7ba592"
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />

            <Text style={styles.label}>Password</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="Minimum 6 characters"
              placeholderTextColor="#7ba592"
              secureTextEntry
              style={styles.input}
            />

            {mode === 'register' ? (
              <>
                <Text style={styles.label}>Invite Code (Optional)</Text>
                <TextInput
                  value={inviteCode}
                  onChangeText={setInviteCode}
                  placeholder="e.g. AARAV01"
                  placeholderTextColor="#7ba592"
                  autoCapitalize="characters"
                  style={styles.input}
                />
              </>
            ) : null}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}

            <TouchableOpacity onPress={handleSubmit} disabled={busy} activeOpacity={0.85}>
              <LinearGradient colors={GRADIENTS.goldCard} style={styles.submitBtn}>
                {busy ? (
                  <ActivityIndicator color={COLORS.textDark} />
                ) : (
                  <Text style={styles.submitText}>
                    {mode === 'admin'
                      ? 'Sign In as Admin 🛡️'
                      : mode === 'login'
                      ? 'Sign In to AuraParty'
                      : 'Register & Join'}
                  </Text>
                )}
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setShowServerConfig((v) => !v)}
              style={styles.serverToggle}
            >
              <Text style={styles.serverToggleText}>
                ⚙ Backend API URL ({serverInput})
              </Text>
            </TouchableOpacity>

            {showServerConfig ? (
              <View style={styles.serverBox}>
                <Text style={styles.serverHelp}>
                  For physical phone over Wi-Fi, enter your server LAN IP (e.g. http://192.168.1.5:4000).
                </Text>
                <TextInput
                  value={serverInput}
                  onChangeText={setServerInput}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
            ) : null}

            <View style={styles.safetyNote}>
              <Text style={styles.safetyNoteText}>
                🔒 Real Accounts • Cashfree UPI/Card Gateway • 70% Transparent Creator Gifting • Zero Gambling
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 18 },
  brandBox: { alignItems: 'center', marginBottom: 22 },
  logoBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#fff5cf',
    marginBottom: 10,
  },
  logoEmoji: { fontSize: 34 },
  brandTitle: { fontSize: 28, fontWeight: '900', color: COLORS.goldLight, letterSpacing: 0.5 },
  brandSub: { fontSize: 12, color: COLORS.textEmeraldMuted, marginTop: 4, textAlign: 'center' },
  card: {
    backgroundColor: 'rgba(11, 58, 40, 0.92)',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1.5,
    borderColor: COLORS.goldPrimary,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.28)',
    borderRadius: 16,
    padding: 4,
    marginBottom: 14,
  },
  modeTab: { flex: 1, paddingVertical: 9, borderRadius: 12, alignItems: 'center' },
  modeTabActive: { backgroundColor: COLORS.goldPrimary },
  modeText: { color: COLORS.textLight, fontWeight: '700', fontSize: 14 },
  modeTextActive: { color: COLORS.textDark, fontWeight: '800' },
  label: { color: COLORS.goldLight, fontSize: 12, fontWeight: '700', marginBottom: 5, marginTop: 8 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.28)',
    fontSize: 14,
  },
  genderRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  genderChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(245,194,66,0.25)',
  },
  genderChipActive: { backgroundColor: COLORS.goldPrimary },
  genderText: { color: COLORS.textLight, fontWeight: '700', fontSize: 12 },
  errorText: {
    color: '#ff9494',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10,
    textAlign: 'center',
  },
  submitBtn: {
    borderRadius: 24,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 16,
  },
  submitText: { color: COLORS.textDark, fontWeight: '900', fontSize: 15 },
  serverToggle: { marginTop: 14, alignItems: 'center' },
  serverToggleText: { color: COLORS.textEmeraldMuted, fontSize: 11 },
  serverBox: { marginTop: 8 },
  serverHelp: { color: '#bce8d2', fontSize: 11, marginBottom: 6 },
  safetyNote: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  safetyNoteText: {
    color: '#a3d9bf',
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
  adminBanner: {
    backgroundColor: 'rgba(245, 194, 66, 0.14)',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.goldPrimary,
    marginBottom: 8,
  },
  adminBannerText: {
    color: COLORS.goldLight,
    fontSize: 11,
    fontWeight: '700',
    lineHeight: 16,
  },
});
