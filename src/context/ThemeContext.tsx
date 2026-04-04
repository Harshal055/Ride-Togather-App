import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Logger } from '../services/LoggerService';

type Theme = 'dark' | 'light';

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  colors: {
    background: string;
    surface: string;
    surfaceVariant: string;
    primary: string;
    text: string;
    textSecondary: string;
    border: string;
    error: string;
    success: string;
    warning: string;
  };
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const THEME_STORAGE_KEY = '@app_theme';

// Color palettes
// Color palettes
const darkColors = {
  background: '#0B0E11',    // Rich Midnight
  surface: '#151A21',       // Deep Gunmetal
  surfaceVariant: '#1E242E', // Lighter Gunmetal
  primary: '#D4FF00',       // Neon Lime
  text: '#F8FAFC',          // Off-white for better readability
  textSecondary: '#94A3B8', // Slate 400
  border: '#2A3241',        // Subtle Blue-Grey
  error: '#FF4444',
  success: '#00D158',       // More vibrant green
  warning: '#FFAC1C',
};

const lightColors = {
  background: '#FFFFFF',
  surface: '#F8FAFC',       // Slate 50
  surfaceVariant: '#E2E8F0', // Slate 200
  primary: '#65A30D',       // Deep Lime
  text: '#0F172A',          // Slate 900
  textSecondary: '#64748B', // Slate 500
  border: '#CBD5E1',        // Slate 300
  error: '#EF4444',
  success: '#10B981',
  warning: '#F59E0B',
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');

  // Load theme from storage on mount
  useEffect(() => {
    loadTheme();
  }, []);

  const loadTheme = useCallback(async () => {
    try {
      const savedTheme = await AsyncStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setTheme(savedTheme);
      }
    } catch (error) {
      Logger.error('Failed to load theme', error);
    }
  }, []);

  const toggleTheme = useCallback(async () => {
    const newTheme: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
    
    try {
      await AsyncStorage.setItem(THEME_STORAGE_KEY, newTheme);
    } catch (error) {
      Logger.error('Failed to save theme', error);
    }
  }, [theme]);

  const colors = theme === 'dark' ? darkColors : lightColors;
  const contextValue = useMemo(() => ({ theme, toggleTheme, colors }), [theme, toggleTheme, colors]);

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }
  return context;
}
