import React, { useState, useRef, useEffect } from 'react';
import { 
  View, Text, StyleSheet, Pressable, TextInput, 
  Animated, KeyboardAvoidingView, Platform, Dimensions, StatusBar, Easing, Image
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Mail, Lock, Bike, Eye, EyeOff, ArrowRight, CheckSquare, Square } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { TermsModal } from '../components/TermsModal';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Alert } from '../utils/Alert';
import { LinearGradient } from 'expo-linear-gradient';

const { width, height } = Dimensions.get('window');

type LoginProps = {
  navigation: NativeStackNavigationProp<any>;
};

export default function Login({ navigation }: LoginProps) {
  const insets = useSafeAreaInsets();
  const { login, loading, loginWithGoogle } = useAuth();
  const { theme, colors } = useTheme();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTerms, setShowTerms] = useState(false);
  
  // Animations
  const logoAnim = useRef(new Animated.Value(0)).current;
  const formAnim = useRef(new Animated.Value(50)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  
  // Breathing Background Animation
  const blob1Anim = useRef(new Animated.Value(0)).current;
  const blob2Anim = useRef(new Animated.Value(0)).current;

  const styles = React.useMemo(() => createStyles(colors, theme), [colors, theme]);

  useEffect(() => {
    // Entrance Animation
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

  const handleLogin = async () => {
    setEmailError("");
    setPasswordError("");

    let hasError = false;
    if (!email) { setEmailError("Email is required"); hasError = true; }
    if (!password) { setPasswordError("Password is required"); hasError = true; }
    if (!termsAccepted) {
      Alert.alert("Terms Required", "Please review and accept the Terms & Conditions to sign in.");
      setShowTerms(true);
      return;
    }
    if (hasError) return;

    try {
      await login(email, password);
    } catch (error: any) {
      if (error.code === 'auth/wrong-password' || error.message?.includes('password')) {
        setPasswordError("Incorrect password");
      } else if (error.code === 'auth/user-not-found' || error.code === 'auth/invalid-email') {
        setEmailError("Account not found");
      } else if (error.code === 'auth/too-many-requests') {
        Alert.error("Access Blocked", "Too many failed attempts. Try again later.");
      } else if (error.code === 'account/deleted') {
        Alert.error("Account Deleted", "This account has already been deleted and can no longer be accessed.");
      } else {
        Alert.error("Login Failed", error.message);
      }
    }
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
            colors={['#0F172A', '#1E293B', '#0F172A']} // Slate 900 -> Slate 800 -> Slate 900
            style={StyleSheet.absoluteFill}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          />
          {/* Glass Overlay to blur blobs */}
          <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15, 23, 42, 0.7)' }]} />
          
          {/* Animated Blobs */}
          <Animated.View style={[
              styles.blob, 
              styles.blob1, 
              { transform: [{ scale: blob1Scale }, { translateY: blob1TranslateY }] } 
          ]} />
          <Animated.View style={[
              styles.blob, 
              styles.blob2, 
              { transform: [{ scale: blob2Scale }, { translateY: blob2TranslateY }] } 
          ]} />
          


      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={[styles.content, { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 20 }]}
      >
        {/* Logo Section */}
        <Animated.View style={[styles.logoSection, { transform: [{ scale: logoAnim }] }]}>
          <View style={styles.logoRing}>
              <LinearGradient
                colors={[colors.primary, '#CCFF00']}
                style={styles.logoContainer}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Bike size={48} color="#000" strokeWidth={2.5} />
              </LinearGradient>
          </View>
          <Text style={styles.appName}>MOTOTRACK</Text>
          <Text style={styles.tagline}>Ride Together. Stay Connected.</Text>
        </Animated.View>

        {/* Form Section */}
        <Animated.View style={[
          styles.formSection, 
          { transform: [{ translateY: formAnim }], opacity: opacityAnim }
        ]}>
            
          {/* Email Input */}
          <View style={styles.inputWrapper}>
            <View style={[styles.inputContainer, emailError && styles.inputError]}>
              <View style={styles.iconContainer}>
                 <Mail size={20} color={emailError ? '#F87171' : '#94A3B8'} />
              </View>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={(t) => { setEmail(t); setEmailError(""); }}
                placeholder="Email or Username"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>
            {emailError ? <Text style={styles.errorText}>{emailError}</Text> : null}
          </View>

          {/* Password Input */}
          <View style={styles.inputWrapper}>
            <View style={[styles.inputContainer, passwordError && styles.inputError]}>
              <View style={styles.iconContainer}>
                <Lock size={20} color={passwordError ? '#F87171' : '#94A3B8'} />
              </View>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={(t) => { setPassword(t); setPasswordError(""); }}
                placeholder="Password"
                placeholderTextColor="#64748B"
                secureTextEntry={!showPassword}
              />
              <Pressable onPress={() => setShowPassword(!showPassword)} hitSlop={10} style={styles.eyeIcon}>
                {showPassword ? 
                  <EyeOff size={20} color="#64748B" /> : 
                  <Eye size={20} color="#64748B" />
                }
              </Pressable>
            </View>
            {passwordError ? <Text style={styles.errorText}>{passwordError}</Text> : null}
          </View>

          {/* Forgot Password */}
          <Pressable
            style={styles.forgotBtn}
            onPress={() => navigation.navigate("ForgotPassword")}
          >
            <Text style={styles.forgotText}>Forgot Password?</Text>
          </Pressable>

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

          {/* Login Button */}
          <Pressable 
            style={({pressed}) => [styles.loginButton, pressed && styles.buttonPressed]}
            onPress={handleLogin} 
            disabled={loading}
          >
            <LinearGradient
              colors={loading ? ['#334155', '#1E293B'] : [colors.primary, '#A3E635']} // Lime 400
              style={styles.buttonGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Text style={[styles.loginBtnText, loading && { color: '#94A3B8' }]}>
                  {loading ? "SIGNING IN..." : "SIGN IN"}
              </Text>
              {!loading && <ArrowRight size={22} color="#000" strokeWidth={2.5} />}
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

        {/* Sign Up Link */}
        <Animated.View style={[styles.footer, { opacity: opacityAnim }]}>
          <Text style={styles.footerText}>Don't have an account?</Text>
          <Pressable onPress={() => navigation.replace("SignUp")}>
            <Text style={styles.footerLink}> Create Account</Text>
          </Pressable>
        </Animated.View>
      </KeyboardAvoidingView>

      <TermsModal
        visible={showTerms}
        onClose={() => setShowTerms(false)}
      />
    </View>
  );
}

const createStyles = (colors: any, theme: string) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F172A', // Fallback color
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
    backgroundColor: '#3B82F6', // Blue 500
    bottom: -width * 0.1,
    right: -width * 0.1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
    zIndex: 10,
  },
  logoSection: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logoRing: {
    padding: 4,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 32,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  logoContainer: {
    width: 80,
    height: 80,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 20,
  },
  appName: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 2,
    marginBottom: 4,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  tagline: {
    fontSize: 15,
    color: '#94A3B8', // Slate 400
    fontWeight: '500',
    letterSpacing: 0.5,
  },
  formSection: {
    gap: 16,
  },
  inputWrapper: {
    gap: 6,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.7)', // Slate 800 with opacity
    borderRadius: 16,
    height: 60,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    paddingRight: 16,
  },
  inputError: {
    borderColor: '#F87171',
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
  },
  iconContainer: {
    width: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: { 
    flex: 1, 
    color: '#F1F5F9', // Slate 100
    fontSize: 16,
    fontWeight: '500',
    height: '100%',
  },
  eyeIcon: {
      padding: 8,
  },
  errorText: {
    color: '#F87171',
    fontSize: 12,
    marginLeft: 4,
    fontWeight: '600',
  },
  forgotBtn: {
    alignSelf: 'flex-end',
    marginTop: 4,
    marginBottom: 8,
  },
  forgotText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  loginButton: {
    marginTop: 8,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  buttonPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.95,
  },
  buttonGradient: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loginBtnText: { 
    fontSize: 18, 
    fontWeight: '800', 
    color: '#020617', // Slate 950
    letterSpacing: 0.5,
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
      color: '#E2E8F0',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 40,
  },
  footerText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '500',
  },
  footerLink: {
    color: colors.primary,
    fontWeight: 'bold',
    fontSize: 14,
  },
  termsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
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
