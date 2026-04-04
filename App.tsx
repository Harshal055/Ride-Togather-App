import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "./src/context/AuthContext";
import { ThemeProvider } from "./src/context/ThemeContext";
import { AlertProvider } from "./src/components/AlertProvider";
import AppNavigator from "./src/navigation/AppNavigator";
import { SettingsProvider } from "./src/context/SettingsContext";
import { NotificationProvider } from "./src/context/NotificationContext";

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <SettingsProvider>
            <NotificationProvider>
              <AlertProvider>
                <AppNavigator />
              </AlertProvider>
            </NotificationProvider>
          </SettingsProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
