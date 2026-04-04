import {
  View,
  Text,
  StyleSheet,
  TextInput,
  Pressable,
  ActivityIndicator
} from "react-native";
import { Mail, Bike, ArrowLeft, Lock } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React, { useState } from "react";
import { auth } from '../firebase/firebaseConfig'; 
import { sendPasswordResetEmail } from 'firebase/auth';
import CustomAlert from "../components/CustomAlert";
import { useTheme } from '../context/ThemeContext';

type ForgotPasswordProps = {
  navigation: NativeStackNavigationProp<any>;
};

export default function ForgotPassword({ navigation }: ForgotPasswordProps) {
  const insets = useSafeAreaInsets();
  const { theme, colors } = useTheme();
  
  // Steps: 0 = Email, 1 = OTP, 2 = New Password
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);

  // Form State
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Error States
  const [error, setError] = useState(""); // Generic top error or specific field error logic
  
  const styles = React.useMemo(() => createStyles(colors), [colors]);

  // Alert State
  const [alertVisible, setAlertVisible] = useState(false);
  const [alertConfig, setAlertConfig] = useState({ title: '', message: '', buttons: [] as any[]});

  const showAlert = (title: string, message: string, buttons: any[] = []) => {
      setAlertConfig({ title, message, buttons });
      setAlertVisible(true);
  };

  const handleStep1 = async () => {
      if (!email || !email.includes('@')) {
          setError("Please enter a valid email.");
          return;
      }
      setLoading(true);
      // Simulate API call to send OTP
      setTimeout(() => {
          setLoading(false);
          setError("");
          setStep(1);
          console.log("Mock OTP Sent: 1234");
          // Optional: Show toast or small alert
      }, 1500);
  };

  const handleStep2 = () => {
      if (otp !== "1234") {
          setError("Invalid OTP. Try '1234'");
          return;
      }
      setError("");
      setStep(2);
  };

  const handleStep3 = () => {
      if (newPassword.length < 6) {
          setError("Password must be at least 6 characters.");
          return;
      }
      if (newPassword !== confirmPassword) {
          setError("Passwords do not match.");
          return;
      }

      setLoading(true);
      // Simulate Password Reset API
      setTimeout(() => {
          setLoading(false);
          showAlert("Success", "Your password has been reset successfully!", [
              { text: "Login Now", onPress: () => { setAlertVisible(false); navigation.goBack(); } }
          ]);
      }, 1500);
  };

  const renderContent = () => {
      if (step === 0) {
          // STEP 0: EMAIL
          return (
             <>
                <Text style={styles.label}>Email</Text>
                <View style={[styles.inputContainer, error ? { borderColor: '#FF4444' } : {}]}>
                  <Mail size={20} color={error ? "#FF4444" : "#A0A0A0"} />
                  <TextInput
                    style={styles.input}
                    value={email}
                    onChangeText={(t) => { setEmail(t); setError(""); }}
                    placeholder="rider@example.com"
                    placeholderTextColor="#888"
                    keyboardType="email-address"
                    autoCapitalize="none"
                  />
                </View>
                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Pressable style={[styles.mainButton, loading && {opacity: 0.7}]} onPress={handleStep1} disabled={loading}>
                  {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.btnText}>Send OTP</Text>}
                </Pressable>
             </>
          );
      } else if (step === 1) {
          // STEP 1: OTP
          return (
             <>
                <Text style={styles.stepTitle}>Enter OTP</Text>
                <Text style={styles.stepSub}>Code sent to {email}</Text>

                <View style={[styles.inputContainer, error ? { borderColor: colors.error } : {}]}>
                  <TextInput
                    style={[styles.input, { textAlign: 'center', fontSize: 24, letterSpacing: 5 }]}
                    value={otp}
                    onChangeText={(t) => { setOtp(t); setError(""); }}
                    placeholder="####"
                    placeholderTextColor={colors.textSecondary}
                    keyboardType="number-pad"
                    maxLength={4}
                  />
                </View>
                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Pressable style={[styles.mainButton, { marginTop: 30 }]} onPress={handleStep2}>
                  <Text style={styles.btnText}>Verify Code</Text>
                </Pressable>
                
                <Pressable onPress={() => setStep(0)} style={{marginTop: 20}}>
                     <Text style={{color: colors.primary}}>Change Email</Text>
                </Pressable>
             </>
          );
      } else {
          // STEP 2: NEW PASSWORD
          return (
             <>
                <Text style={styles.stepTitle}>Reset Password</Text>

                {/* New Pass */}
                <Text style={styles.label}>New Password</Text>
                <View style={styles.inputContainer}>
                  <Lock size={20} color={colors.textSecondary} />
                  <TextInput
                    style={styles.input}
                    value={newPassword}
                    onChangeText={(t) => { setNewPassword(t); setError(""); }}
                    placeholder="New Password"
                    placeholderTextColor={colors.textSecondary}
                    secureTextEntry
                  />
                </View>

                {/* Confirm Pass */}
                <Text style={[styles.label, { marginTop: 15 }]}>Confirm Password</Text>
                <View style={styles.inputContainer}>
                  <Lock size={20} color={colors.textSecondary} />
                  <TextInput
                    style={styles.input}
                    value={confirmPassword}
                    onChangeText={(t) => { setConfirmPassword(t); setError(""); }}
                    placeholder="Confirm Password"
                    placeholderTextColor={colors.textSecondary}
                    secureTextEntry
                  />
                </View>

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Pressable style={[styles.mainButton, loading && {opacity: 0.7}]} onPress={handleStep3}>
                  {loading ? <ActivityIndicator color={colors.background} /> : <Text style={styles.btnText}>Set New Password</Text>}
                </Pressable>
             </>
          );
      }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top + 20 }]}>
      <CustomAlert 
         visible={alertVisible}
         title={alertConfig.title}
         message={alertConfig.message}
         buttons={alertConfig.buttons}
         onClose={() => setAlertVisible(false)}
      />

      {/* Back Button */}
      <Pressable
        style={styles.backButton}
        onPress={() => navigation.goBack()}
      >
        <ArrowLeft size={20} color={colors.primary} />
        <Text style={styles.backText}>Back to Login</Text>
      </Pressable>

      {/* Content */}
      <View style={styles.content}>
        <View style={styles.iconBike}>
          <Bike size={48} color={theme === 'dark' ? colors.background : colors.surface} />
        </View>

        {step === 0 && (
            <>
                <Text style={styles.title}>Forgot Password?</Text>
                <Text style={styles.subtitle}>No worries, we'll send you reset instructions</Text>
            </>
        )}

        {renderContent()}

      </View>
    </View>
  );
}

const createStyles = (colors: any) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 30,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 16,
  },
  backText: {
    color: colors.primary,
    fontSize: 16,
    marginLeft: 8,
  },
  content: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 100,
  },
  iconBike: {
    height: 80,
    width: 80,
    borderRadius: 20, // Curvy
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: colors.text,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: colors.textSecondary,
    marginBottom: 40,
    textAlign: 'center'
  },
  label: {
    fontSize: 14,
    color: colors.textSecondary,
    alignSelf: "flex-start",
    marginBottom: 8,
    width: "100%",
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16, // Curvy
    height: 55,
    width: "100%",
    paddingHorizontal: 15,
    backgroundColor: colors.surface
  },
  input: {
    flex: 1,
    color: colors.text,
    fontSize: 16,
    marginLeft: 12,
  },
  mainButton: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 16, // Curvy
    width: "100%",
    alignItems: "center",
    marginTop: 24
  },
  btnText: {
    fontSize: 18,
    fontWeight: "bold",
    color: colors.background,
  },
  errorText: {
    color: colors.error,
    fontSize: 12,
    marginTop: 5,
    alignSelf: 'flex-start',
    marginLeft: 5
  },
  stepTitle: {
      fontSize: 24, fontWeight: 'bold', color: colors.text, marginBottom: 10
  },
  stepSub: {
      fontSize: 14, color: colors.textSecondary, marginBottom: 30
  }
});