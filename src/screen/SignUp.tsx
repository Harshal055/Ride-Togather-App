import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ScrollView,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
  StatusBar,
  Easing,
  Image
} from "react-native";
import { Mail, Lock, Bike, User, AtSign, ArrowRight, Eye, EyeOff, Check, X, AlertCircle as AlertIcon, CheckSquare, Square } from "lucide-react-native";
import { TermsModal } from "../components/TermsModal";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import { useSettings } from "../context/SettingsContext";
import { Alert } from "../utils/Alert";
import { LinearGradient } from "expo-linear-gradient";

const { width, height } = Dimensions.get('window');

type SignUpProps = {
  navigation: NativeStackNavigationProp<any>;
};

export default function SignUp({ navigation }: SignUpProps) {
  const insets = useSafeAreaInsets();
  const { register, loading, checkUsernameAvailable, loginWithGoogle } = useAuth();
  const { theme, colors } = useTheme();
  const { registrationsEnabled } = useSettings();

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [usernameAvailable, setUsernameAvailable] = useState<boolean | null>(null);
  const [checkingUsername, setCheckingUsername] = useState(false);
  const [checkingError, setCheckingError] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  // Animations
  const logoAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(30)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const usernameCheckTimeout = useRef<NodeJS.Timeout | null>(null);
  
  // Breathing Background Animation
  const blob1Anim = useRef(new Animated.Value(0)).current;
  const blob2Anim = useRef(new Animated.Value(0)).current;

  const styles = React.useMemo(() => createStyles(colors), [colors]);

  useEffect(() => {
    Animated.sequence([
      Animated.spring(logoAnim, { toValue: 1, tension: 50, friction: 7, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(formAnim, { toValue: 0, duration: 600, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(opacityAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();

    // Breathing Blobs
    const breathe = (anim: Animated.Value, duration: number, delay: number) => {
        Animated.loop(
          Animated.sequence([
              Animated.timing(anim, { toValue: 1, duration: duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
              Animated.timing(anim, { toValue: 0, duration: duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
          ])
        ).start();
      };
  
      breathe(blob1Anim, 4000, 0);
      setTimeout(() => breathe(blob2Anim, 5000, 0), 1000);
  }, []);

  const handleUsernameChange = (text: string) => {
    const cleanText = text.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase();
    setUsername(cleanText);
    setUsernameAvailable(null);
    setCheckingError(false); // Reset error state on change
    
    if (usernameCheckTimeout.current) clearTimeout(usernameCheckTimeout.current);
    
    if (cleanText.length < 3) {
      setCheckingUsername(false);
      return;
    }
    
    setCheckingUsername(true);
    usernameCheckTimeout.current = setTimeout(async () => {
      try {
        const available = await checkUsernameAvailable(cleanText);
        setUsernameAvailable(available);
        setCheckingError(false);
      } catch (error) {
        setUsernameAvailable(null);
        setCheckingError(true);
      } finally {
        setCheckingUsername(false);
      }
    }, 500);
  };

  const handleSignUp = async () => {
    if (!registrationsEnabled) return Alert.alert("Registration Closed", "New registrations are currently disabled by the administrator.");
    if (username.length < 3) return Alert.alert("Required", "Username must be at least 3 characters");
    if (!usernameAvailable) return Alert.alert("Unavailable", "Please choose a different username");
    if (!email.includes('@')) return Alert.alert("Invalid", "Enter a valid email address");
    if (password.length < 6) return Alert.alert("Weak Password", "Password must be at least 6 characters");
    if (!termsAccepted) {
      Alert.alert("Terms Required", "Please review and accept the Terms & Conditions to create an account.");
      setShowTerms(true);
      return;
    }

    try {
      // Use username as the initial display name
      await register(email, password, username, username);
    } catch (error: any) {
      Alert.alert("Sign Up Failed", error.message);
    }
  };

  const getUsernameStatus = () => {
    if (username.length < 3) return null;
    if (checkingUsername) return 'checking';
    if (usernameAvailable === true) return 'available';
    if (usernameAvailable === false) return 'taken';
    if (checkingError) return 'error';
    return null;
  };



  const blob1Scale = blob1Anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });
  const blob1TranslateY = blob1Anim.interpolate({ inputRange: [0, 1], outputRange: [0, -20] });
  
  const blob2Scale = blob2Anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] });
  const blob2TranslateY = blob2Anim.interpolate({ inputRange: [0, 1], outputRange: [0, 20] });

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      {/* Dynamic Background */}
      <View style={StyleSheet.absoluteFill}>
          <LinearGradient
            colors={['#0F172A', '#1E293B', '#0F172A']} 
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          />
          <Animated.View style={[ styles.blob, styles.blob1, { transform: [{ scale: blob1Scale }, { translateY: blob1TranslateY }] } ]} />
          <Animated.View style={[ styles.blob, styles.blob2, { transform: [{ scale: blob2Scale }, { translateY: blob2TranslateY }] } ]} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15, 23, 42, 0.7)' }]} />
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 30 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Logo Section */}
          <Animated.View style={[styles.logoSection, { transform: [{ scale: logoAnim }] }]}>
            <View style={styles.logoRing}>
                <LinearGradient
                colors={[colors.primary, '#9FE000']}
                style={styles.logoContainer}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                >
                <Bike size={32} color="#000" strokeWidth={2.5} />
                </LinearGradient>
            </View>
            <Text style={styles.title}>Create Account</Text>
            <Text style={styles.subtitle}>Join the riding community</Text>
          </Animated.View>

          {/* Form */}
          <Animated.View style={[styles.formSection, { transform: [{ translateY: formAnim }], opacity: opacityAnim }]}>
            


            {/* Username */}
            <View style={[
              styles.inputContainer,
              getUsernameStatus() === 'available' && styles.inputSuccess,
              getUsernameStatus() === 'taken' && styles.inputError,
              getUsernameStatus() === 'error' && styles.inputWarning,
            ]}>
              <View style={styles.iconContainer}>
                 <AtSign size={20} color={
                    getUsernameStatus() === 'available' ? '#4ADE80' :
                    getUsernameStatus() === 'taken' ? '#F87171' : 
                    getUsernameStatus() === 'error' ? '#FBBF24' : colors.primary
                } />
              </View>
              <TextInput
                style={styles.input}
                value={username}
                onChangeText={handleUsernameChange}
                placeholder="Username"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
              />
              <View style={styles.statusIcons}>
                {getUsernameStatus() === 'checking' && <Text style={styles.statusText}>...</Text>}
                {getUsernameStatus() === 'available' && <Check size={18} color="#4ADE80" strokeWidth={3} />}
                {getUsernameStatus() === 'taken' && <X size={18} color="#F87171" strokeWidth={3} />}
                {getUsernameStatus() === 'error' && <AlertIcon size={18} color="#FBBF24" strokeWidth={3} />}
              </View>
            </View>
            {getUsernameStatus() === 'taken' && (
              <Text style={styles.errorHint}>Username is already taken</Text>
            )}
            {getUsernameStatus() === 'error' && (
              <Text style={[styles.errorHint, { color: colors.warning }]}>
                Could not verify availability. Check connection.
              </Text>
            )}

            {/* Email */}
            <View style={styles.inputContainer}>
              <View style={styles.iconContainer}>
                 <Mail size={20} color={colors.primary} />
              </View>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="Email Address"
                placeholderTextColor="#64748B"
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            {/* Password */}
            <View style={styles.inputContainer}>
              <View style={styles.iconContainer}>
                 <Lock size={20} color={colors.primary} />
              </View>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="Password (min 6 chars)"
                placeholderTextColor="#64748B"
                secureTextEntry={!showPassword}
              />
              <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10} style={styles.eyeIcon}>
                {showPassword ? <EyeOff size={20} color="#64748B" /> : <Eye size={20} color="#64748B" />}
              </Pressable>
            </View>



            {/* Terms Checkbox */}
            <View style={styles.termsContainer}>
                <Pressable onPress={() => setTermsAccepted(!termsAccepted)} style={styles.checkbox}>
                    {termsAccepted ? (
                        <CheckSquare size={20} color={colors.primary} />
                    ) : (
                        <Square size={20} color={colors.textSecondary} />
                    )}
                </Pressable>
                <View style={{flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center'}}>
                    <Text style={styles.termsText}>I agree to the </Text>
                    <Pressable onPress={() => setShowTerms(true)} hitSlop={8}>
                        <Text style={styles.termsLink}>Terms & Conditions</Text>
                    </Pressable>
                </View>
            </View>

            {/* Sign Up Button */}
            <Pressable 
              style={({pressed}) => [styles.signUpButton, pressed && styles.buttonPressed]}
              onPress={handleSignUp}
              disabled={loading}
            >
              <LinearGradient
                colors={loading ? ['#334155', '#1E293B'] : [colors.primary, '#A3E635']}
                style={styles.buttonGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Text style={styles.signUpBtnText}>{loading ? "CREATING..." : "CREATE ACCOUNT"}</Text>
                {!loading && <ArrowRight size={20} color="#000" strokeWidth={2.5} />}
              </LinearGradient>
            </Pressable>


            {/* Divider */}
            <View style={styles.dividerContainer}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>OR CONTINUE WITH</Text>
                <View style={styles.dividerLine} />
            </View>
            
            {/* Google Button */}
            <Pressable 
              style={({pressed}) => [styles.googleButton, pressed && styles.buttonPressed]}
              onPress={loginWithGoogle} 
              disabled={loading}
            >
              <View style={styles.googleBtnContent}>
                  <Image source={require('../../assets/google-logo.png')} style={styles.googleLogo} />
                  <Text style={styles.googleBtnLabel}>Sign in with Google</Text>
              </View>
            </Pressable>
          </Animated.View>

          {/* Login Link */}
          <Animated.View style={[styles.footer, { opacity: opacityAnim }]}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Pressable onPress={() => navigation.navigate("Login")}>
              <Text style={styles.footerLink}> Sign In</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <TermsModal
        visible={showTerms}
        onClose={() => setShowTerms(false)}
      />
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A',
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.4,
  },
  blob1: {
    width: width * 0.8,
    height: width * 0.8,
    backgroundColor: colors.primary,
    top: -width * 0.2,
    left: -width * 0.2,
  },
  blob2: {
    width: width * 0.7,
    height: width * 0.7,
    backgroundColor: '#3B82F6',
    bottom: -width * 0.1,
    right: -width * 0.1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    zIndex: 10,
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: 32,
  },
  logoRing: {
    padding: 3,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 26,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  logoContainer: {
    width: 64,
    height: 64,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 1,
    marginBottom: 4,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  subtitle: {
    fontSize: 14,
    color: '#94A3B8',
    fontWeight: '500',
  },
  formSection: {
    gap: 14,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
    borderRadius: 14,
    height: 56,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingRight: 16,
  },
  iconContainer: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputSuccess: {
    borderColor: 'rgba(74, 222, 128, 0.5)',
    backgroundColor: 'rgba(74, 222, 128, 0.1)',
  },
  inputError: {
    borderColor: 'rgba(248, 113, 113, 0.5)',
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
  },
  inputWarning: {
    borderColor: 'rgba(251, 191, 36, 0.5)',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
  },
  input: {
    flex: 1,
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '500',
    height: '100%',
  },
  statusIcons: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8
  },
  statusText: {
    color: '#94A3B8',
    fontSize: 16,
    fontWeight: '600',
  },
  errorHint: {
    color: '#F87171',
    fontSize: 12,
    marginLeft: 16,
    marginTop: -8,
    fontWeight: '500',
  },
  eyeIcon: {
      padding: 8,
  },
  signUpButton: {
    marginTop: 16,
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 10,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.95,
  },
  buttonGradient: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  signUpBtnText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#020617',
    letterSpacing: 1,
  },
  dividerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 8,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  dividerText: {
    color: '#64748B', // Slate 500
    marginHorizontal: 16,
    fontSize: 12,
    fontWeight: '600',
  },
  googleButton: {
    backgroundColor: 'rgba(30, 41, 59, 0.7)',
    borderRadius: 20,
    height: 60,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  googleBtnContent: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      height: '100%',
      gap: 12
  },
  googleLogo: {
      width: 24,
      height: 24,
      resizeMode: 'contain',
  },
  googleBtnLabel: {
      fontSize: 16,
      fontWeight: '700',
      color: '#E2E8F0', // Slate 200
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 32,
  },
  footerText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '500',
  },
  footerLink: {
    fontWeight: 'bold',
    fontSize: 14,
  },
  termsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 10,
    paddingHorizontal: 4
  },
  checkbox: {
      padding: 4
  },
  termsText: {
      color: '#94A3B8',
      fontSize: 13,
      fontWeight: '500'
  },
  termsLink: {
      color: colors.primary,
      fontWeight: '700',
      textDecorationLine: 'underline'
  }
});
