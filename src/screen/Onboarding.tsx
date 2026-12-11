import React, { useState, useRef, useEffect } from 'react';
import { 
  View, Text, StyleSheet, Pressable, TextInput, 
  Animated, KeyboardAvoidingView, Platform, Dimensions, StatusBar, Easing, ScrollView
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { 
  User, Bike, Phone, MapPin, ArrowRight, ArrowLeft, Check, LogOut, Shield, Info, Heart
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Alert } from '../utils/Alert';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import { requestLocationPermissions, openLocationSettings } from '../services/LocationService';

const { width, height } = Dimensions.get('window');

export default function Onboarding() {
  const insets = useSafeAreaInsets();
  const { logout, updateUserProfile, user } = useAuth();
  const { colors, theme } = useTheme();

  const [currentStep, setCurrentStep] = useState(0);
  const [error, setError] = useState('');

  // Step 1: Profile Details
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | null>(
    (user?.gender as 'male' | 'female' | 'other') || null
  );

  // Step 2: Garage
  const [bikeModel, setBikeModel] = useState(user?.bikeDetails?.model || '');
  const [bikePlate, setBikePlate] = useState(user?.bikeDetails?.plate || '');

  // Step 3: Emergency Contact
  const [contactName, setContactName] = useState(user?.emergencyContact?.name || '');
  const [contactPhone, setContactPhone] = useState(user?.emergencyContact?.phone || '');

  // Step 4: Permissions
  const [hasPermission, setHasPermission] = useState(false);
  const [checkingPermission, setCheckingPermission] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Animations
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0.25)).current;
  
  // Background breathing blobs
  const blob1Anim = useRef(new Animated.Value(0)).current;
  const blob2Anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    // Check initial permission status
    checkPermission();

    // Start background breathing animations
    const breathe = (anim: Animated.Value, duration: number) => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, { toValue: 1, duration: duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
          Animated.timing(anim, { toValue: 0, duration: duration, easing: Easing.inOut(Easing.ease), useNativeDriver: true })
        ])
      ).start();
    };
    breathe(blob1Anim, 5000);
    setTimeout(() => breathe(blob2Anim, 6000), 1500);
  }, []);

  // Update progress bar
  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: (currentStep + 1) / 4,
      duration: 300,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false
    }).start();
  }, [currentStep]);

  const checkPermission = async () => {
    setCheckingPermission(true);
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      setHasPermission(status === 'granted');
    } catch (e) {
      console.log('Error checking location permission:', e);
    } finally {
      setCheckingPermission(false);
    }
  };

  const handleRequestPermission = async () => {
    const granted = await requestLocationPermissions();
    setHasPermission(granted);
    if (granted) {
      Alert.success('Permission Granted', 'Location access has been configured successfully.');
    } else {
      Alert.error('Permission Denied', 'Foreground location permission is required. Please grant it.');
    }
  };

  const handleOpenSettings = async () => {
    await openLocationSettings();
    // Re-check after returning from settings
    setTimeout(checkPermission, 1500);
  };

  const validateStep = (): boolean => {
    setError('');
    if (currentStep === 0) {
      if (!fullName.trim()) {
        setError('Full Name is required');
        return false;
      }
      if (fullName.trim().length < 3) {
        setError('Full Name must be at least 3 characters');
        return false;
      }
      if (!gender) {
        setError('Please select your gender');
        return false;
      }
    } else if (currentStep === 1) {
      if (!bikeModel.trim()) {
        setError('Bike model/make is required');
        return false;
      }
      if (!bikePlate.trim()) {
        setError('License plate number is required');
        return false;
      }
    } else if (currentStep === 2) {
      if (!contactName.trim()) {
        setError('Emergency contact name is required');
        return false;
      }
      if (!contactPhone.trim()) {
        setError('Emergency contact phone number is required');
        return false;
      }
      if (contactPhone.trim().length < 8) {
        setError('Please enter a valid emergency contact phone');
        return false;
      }
    } else if (currentStep === 3) {
      if (!hasPermission) {
        setError('Location permission is mandatory to use tracking features.');
        return false;
      }
    }
    return true;
  };

  const nextStep = () => {
    if (!validateStep()) return;
    
    if (currentStep < 3) {
      goToStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const prevStep = () => {
    if (currentStep > 0) {
      goToStep(currentStep - 1);
    }
  };

  const goToStep = (step: number) => {
    setError('');
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      useNativeDriver: true
    }).start(() => {
      setCurrentStep(step);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true
      }).start();
    });
  };

  const handleComplete = async () => {
    setSubmitting(true);
    try {
      await updateUserProfile({
        fullName: fullName.trim(),
        displayName: fullName.trim(),
        gender: gender || 'male',
        bikeDetails: {
          model: bikeModel.trim(),
          plate: bikePlate.trim(),
        },
        emergencyContact: {
          name: contactName.trim(),
          phone: contactPhone.trim(),
        },
        isOnboarded: true,
      });
      
      Alert.success('Welcome!', 'Onboarding completed successfully.');
    } catch (e: any) {
      Alert.error('Error saving profile', e.message || 'Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Interpolate breathing background animations
  const blob1Scale = blob1Anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });
  const blob1TranslateY = blob1Anim.interpolate({ inputRange: [0, 1], outputRange: [0, -15] });
  const blob2Scale = blob2Anim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });
  const blob2TranslateY = blob2Anim.interpolate({ inputRange: [0, 1], outputRange: [0, 15] });

  // Custom step names & icons
  const steps = [
    { title: 'Profile', icon: User },
    { title: 'Garage', icon: Bike },
    { title: 'Emergency', icon: Shield },
    { title: 'Location', icon: MapPin },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      
      {/* Background Gradient & Animated Blobs */}
      <View style={StyleSheet.absoluteFill}>
        <LinearGradient
          colors={['#0F172A', '#1E293B', '#0F172A']} // Slate 900 -> Slate 800 -> Slate 900
          style={StyleSheet.absoluteFill}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(15, 23, 42, 0.75)' }]} />
        
        <Animated.View style={[
          styles.blob, 
          styles.blob1, 
          { backgroundColor: colors.primary, transform: [{ scale: blob1Scale }, { translateY: blob1TranslateY }] }
        ]} />
        <Animated.View style={[
          styles.blob, 
          styles.blob2, 
          { transform: [{ scale: blob2Scale }, { translateY: blob2TranslateY }] }
        ]} />
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <View style={[styles.mainLayout, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 15 }]}>
          
          {/* Header Action Bar */}
          <View style={styles.headerBar}>
            <View>
              <Text style={styles.headerWelcome}>GETTING STARTED</Text>
              <Text style={styles.headerSubtitle}>Set up your rider profile</Text>
            </View>
            <Pressable 
              style={({ pressed }) => [styles.logoutBtn, pressed && styles.btnPressed]}
              onPress={logout}
            >
              <LogOut size={16} color="#F87171" style={{ marginRight: 6 }} />
              <Text style={styles.logoutText}>Exit</Text>
            </Pressable>
          </View>

          {/* Stepper Progress bar */}
          <View style={styles.stepperContainer}>
            <View style={styles.progressBarBg}>
              <Animated.View 
                style={[
                  styles.progressBarFill, 
                  { 
                    backgroundColor: colors.primary,
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%']
                    })
                  }
                ]} 
              />
            </View>
            <View style={styles.stepIndicators}>
              {steps.map((s, idx) => {
                const IconComponent = s.icon;
                const isActive = idx === currentStep;
                const isCompleted = idx < currentStep;
                return (
                  <Pressable 
                    key={idx} 
                    style={styles.stepIndicatorWrapper}
                    onPress={() => {
                      // Allow clicking back to completed steps
                      if (idx < currentStep) {
                        goToStep(idx);
                      }
                    }}
                  >
                    <View style={[
                      styles.stepIconCircle,
                      isActive && { borderColor: colors.primary, backgroundColor: 'rgba(212, 255, 0, 0.15)' },
                      isCompleted && { borderColor: colors.success, backgroundColor: 'rgba(0, 209, 88, 0.15)' }
                    ]}>
                      {isCompleted ? (
                        <Check size={14} color={colors.success} strokeWidth={3} />
                      ) : (
                        <IconComponent size={14} color={isActive ? colors.primary : '#64748B'} />
                      )}
                    </View>
                    <Text style={[
                      styles.stepIndicatorLabel,
                      isActive && { color: colors.primary, fontWeight: 'bold' },
                      isCompleted && { color: colors.success }
                    ]}>
                      {s.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Error Message Box */}
          {error ? (
            <View style={styles.errorBox}>
              <Info size={16} color="#F87171" style={{ marginRight: 8 }} />
              <Text style={styles.errorBoxText}>{error}</Text>
            </View>
          ) : null}

          {/* Animated Card Body */}
          <ScrollView 
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Animated.View style={[styles.card, { opacity: fadeAnim }]}>
              {currentStep === 0 && (
                <View style={styles.slideContent}>
                  <View style={styles.iconHeadingRow}>
                    <View style={[styles.headingIconContainer, { backgroundColor: 'rgba(212, 255, 0, 0.1)' }]}>
                      <User size={24} color={colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stepTitle}>Who are you?</Text>
                      <Text style={styles.stepDescription}>Enter your full name and select gender to customize your experience.</Text>
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>FULL NAME</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="John Doe"
                        placeholderTextColor="#475569"
                        value={fullName}
                        onChangeText={(t) => { setFullName(t); setError(''); }}
                        autoCapitalize="words"
                      />
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>GENDER</Text>
                    <View style={styles.genderRow}>
                      {(['male', 'female', 'other'] as const).map((g) => (
                        <Pressable
                          key={g}
                          style={[
                            styles.genderCard,
                            gender === g && { 
                              borderColor: colors.primary, 
                              backgroundColor: 'rgba(212, 255, 0, 0.08)' 
                            }
                          ]}
                          onPress={() => { setGender(g); setError(''); }}
                        >
                          <Text style={[
                            styles.genderText,
                            gender === g && { color: colors.primary, fontWeight: '700' }
                          ]}>
                            {g.toUpperCase()}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>
              )}

              {currentStep === 1 && (
                <View style={styles.slideContent}>
                  <View style={styles.iconHeadingRow}>
                    <View style={[styles.headingIconContainer, { backgroundColor: 'rgba(59, 130, 246, 0.1)' }]}>
                      <Bike size={24} color="#3B82F6" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stepTitle}>Your Ride (Garage)</Text>
                      <Text style={styles.stepDescription}>Let other group riders know what bike model you are riding and identify you easily.</Text>
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>BIKE MODEL / MAKE</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="e.g. Royal Enfield Himalayan 450"
                        placeholderTextColor="#475569"
                        value={bikeModel}
                        onChangeText={(t) => { setBikeModel(t); setError(''); }}
                      />
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>LICENSE PLATE NUMBER</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="e.g. MH12AB1234"
                        placeholderTextColor="#475569"
                        value={bikePlate}
                        onChangeText={(t) => { setBikePlate(t); setError(''); }}
                        autoCapitalize="characters"
                      />
                    </View>
                  </View>
                </View>
              )}

              {currentStep === 2 && (
                <View style={styles.slideContent}>
                  <View style={styles.iconHeadingRow}>
                    <View style={[styles.headingIconContainer, { backgroundColor: 'rgba(239, 68, 68, 0.1)' }]}>
                      <Heart size={24} color="#EF4444" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stepTitle}>Emergency Contact</Text>
                      <Text style={styles.stepDescription}>Critical safety details. If we detect a severe crash, this person will be alerted immediately.</Text>
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>CONTACT PERSON NAME</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="e.g. Father, Spouse, Friend Name"
                        placeholderTextColor="#475569"
                        value={contactName}
                        onChangeText={(t) => { setContactName(t); setError(''); }}
                        autoCapitalize="words"
                      />
                    </View>
                  </View>

                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>EMERGENCY PHONE NUMBER</Text>
                    <View style={styles.inputContainer}>
                      <TextInput
                        style={styles.textInput}
                        placeholder="+91 98765 43210"
                        placeholderTextColor="#475569"
                        value={contactPhone}
                        onChangeText={(t) => { setContactPhone(t); setError(''); }}
                        keyboardType="phone-pad"
                      />
                    </View>
                  </View>
                </View>
              )}

              {currentStep === 3 && (
                <View style={styles.slideContent}>
                  <View style={styles.iconHeadingRow}>
                    <View style={[styles.headingIconContainer, { backgroundColor: 'rgba(168, 85, 247, 0.1)' }]}>
                      <MapPin size={24} color="#A855F7" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.stepTitle}>Enable Location Services</Text>
                      <Text style={styles.stepDescription}>We need location access to display your avatar on the group map and calculate real-time speeds.</Text>
                    </View>
                  </View>

                  <View style={styles.permissionsStateCard}>
                    <View style={styles.permissionStateItem}>
                      <View style={styles.permTextWrapper}>
                        <Text style={styles.permTitle}>Foreground GPS Access</Text>
                        <Text style={styles.permDesc}>Required to share location with ride buddies during active group trips.</Text>
                      </View>
                      <View style={[
                        styles.statusBadge, 
                        hasPermission ? styles.statusBadgeGranted : styles.statusBadgeDenied
                      ]}>
                        <Text style={styles.statusBadgeText}>
                          {checkingPermission ? 'Checking...' : hasPermission ? 'GRANTED' : 'REQUIRED'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {!hasPermission ? (
                    <View style={styles.permissionActionRow}>
                      <Pressable 
                        style={({ pressed }) => [
                          styles.actionBtnPrimary, 
                          { backgroundColor: colors.primary },
                          pressed && styles.btnPressed
                        ]}
                        onPress={handleRequestPermission}
                      >
                        <Text style={styles.actionBtnPrimaryText}>Grant Location Access</Text>
                      </Pressable>

                      <Pressable 
                        style={({ pressed }) => [styles.actionBtnSecondary, pressed && styles.btnPressed]}
                        onPress={handleOpenSettings}
                      >
                        <Text style={styles.actionBtnSecondaryText}>Open Device Settings</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.grantedSuccessBox}>
                      <View style={styles.successIconCircle}>
                        <Check size={28} color="#00D158" strokeWidth={3} />
                      </View>
                      <Text style={styles.grantedSuccessText}>Location Services Active & Configured</Text>
                      <Text style={styles.grantedSuccessSubtext}>You're ready to hit the roads with your crew!</Text>
                    </View>
                  )}
                </View>
              )}
            </Animated.View>
          </ScrollView>

          {/* Footer Controls */}
          <View style={styles.footerControls}>
            {currentStep > 0 ? (
              <Pressable 
                style={({ pressed }) => [styles.prevBtn, pressed && styles.btnPressed]}
                onPress={prevStep}
              >
                <ArrowLeft size={18} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={styles.prevBtnText}>Back</Text>
              </Pressable>
            ) : (
              <View style={{ flex: 1 }} />
            )}

            <Pressable 
              style={({ pressed }) => [
                styles.nextBtn, 
                ((currentStep === 3 && !hasPermission) || submitting) && styles.nextBtnDisabled,
                pressed && styles.btnPressed
              ]}
              onPress={nextStep}
              disabled={(currentStep === 3 && !hasPermission) || submitting}
            >
              <LinearGradient
                colors={(currentStep === 3 && !hasPermission) || submitting ? ['#334155', '#1E293B'] : [colors.primary, '#A3E635']}
                style={styles.nextBtnGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Text style={[
                  styles.nextBtnText, 
                  ((currentStep === 3 && !hasPermission) || submitting) && { color: '#64748B' }
                ]}>
                  {currentStep === 3 ? (submitting ? 'SAVING...' : 'FINISH & START') : 'Continue'}
                </Text>
                {currentStep < 3 && <ArrowRight size={18} color="#000" strokeWidth={2.5} style={{ marginLeft: 6 }} />}
              </LinearGradient>
            </Pressable>
          </View>
          
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0E11',
  },
  blob: {
    position: 'absolute',
    borderRadius: 999,
    opacity: 0.35,
  },
  blob1: {
    width: width * 0.9,
    height: width * 0.9,
    top: -width * 0.25,
    left: -width * 0.2,
  },
  blob2: {
    width: width * 0.8,
    height: width * 0.8,
    backgroundColor: '#3B82F6', // Blue
    bottom: -width * 0.15,
    right: -width * 0.15,
  },
  mainLayout: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    zIndex: 10,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 12,
  },
  headerWelcome: {
    fontSize: 12,
    fontWeight: '900',
    color: '#94A3B8',
    letterSpacing: 2,
  },
  headerSubtitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
    marginTop: 2,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(248, 113, 113, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.15)',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  logoutText: {
    color: '#F87171',
    fontWeight: '700',
    fontSize: 13,
  },
  stepperContainer: {
    marginVertical: 16,
    gap: 12,
  },
  progressBarBg: {
    height: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  stepIndicators: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  stepIndicatorWrapper: {
    alignItems: 'center',
    gap: 6,
    width: width * 0.2,
  },
  stepIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#334155',
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndicatorLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: '#64748B',
    textAlign: 'center',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(248, 113, 113, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.25)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  errorBoxText: {
    color: '#F87171',
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 20,
  },
  card: {
    backgroundColor: 'rgba(21, 26, 33, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 15 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 8,
  },
  slideContent: {
    gap: 20,
  },
  iconHeadingRow: {
    flexDirection: 'row',
    gap: 16,
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  headingIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFF',
  },
  stepDescription: {
    fontSize: 13,
    color: '#94A3B8',
    lineHeight: 18,
    marginTop: 4,
    fontWeight: '500',
  },
  formGroup: {
    gap: 8,
  },
  inputLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 1,
  },
  inputContainer: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    height: 56,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  textInput: {
    fontSize: 16,
    fontWeight: '500',
    color: '#FFF',
  },
  genderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  genderCard: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderRadius: 16,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  permissionsStateCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    padding: 16,
    marginTop: 8,
  },
  permissionStateItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  permTextWrapper: {
    flex: 1,
  },
  permTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFF',
  },
  permDesc: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
    lineHeight: 16,
  },
  statusBadge: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  statusBadgeGranted: {
    backgroundColor: 'rgba(0, 209, 88, 0.15)',
  },
  statusBadgeDenied: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 0.5,
  },
  permissionActionRow: {
    gap: 12,
    marginTop: 8,
  },
  actionBtnPrimary: {
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnPrimaryText: {
    color: '#000',
    fontSize: 15,
    fontWeight: '800',
  },
  actionBtnSecondary: {
    height: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  actionBtnSecondaryText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
  },
  grantedSuccessBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    gap: 10,
  },
  successIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(0, 209, 88, 0.12)',
    borderWidth: 2,
    borderColor: '#00D158',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grantedSuccessText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
  },
  grantedSuccessSubtext: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  footerControls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 12,
    gap: 15,
  },
  prevBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 24,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: 'rgba(15, 23, 42, 0.4)',
  },
  prevBtnText: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
  },
  nextBtn: {
    flex: 1,
    borderRadius: 18,
    overflow: 'hidden',
  },
  nextBtnDisabled: {
    opacity: 0.6,
  },
  nextBtnGradient: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    color: '#020617',
    fontSize: 16,
    fontWeight: '800',
  },
  btnPressed: {
    transform: [{ scale: 0.98 }],
    opacity: 0.9,
  },
});
