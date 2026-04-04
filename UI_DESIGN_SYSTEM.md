# UI Design System - Rider Group App

## 🎨 Color Palette

The app features a high-contrast **Dark Mode** by default, designed for night-time riding visibility, with a secondary **Light Mode**.

### Dark Mode (Default)
| Color Role | Hex Code | Description |
| :--- | :--- | :--- |
| **Primary** | `#D4FF00` | **Neon Lime**. Used for active states, buttons, route lines, and key accents. High visibility. |
| **Background** | `#0B0E11` | **Rich Midnight**. Deepest black/blue for the main background. |
| **Surface** | `#151A21` | **Deep Gunmetal**. Used for cards, headers, and panels. |
| **Surface Variant** | `#1E242E` | **Lighter Gunmetal**. Used for secondary containers. |
| **Text** | `#F8FAFC` | **Off-White**. Main content text. |
| **Text Secondary** | `#94A3B8` | **Slate 400**. Subtitles, timestamps, and hints. |
| **Border** | `#2A3241` | **Subtle Blue-Grey**. Dividers and outlines. |
| **Success** | `#00D158` | Vibrant Green. Online status, completion. |
| **Error** | `#FF4444` | Red. Alerts, errors, disconnection. |
| **Warning** | `#FFAC1C` | Orange. Hazards, cautions. |

### Light Mode
| Color Role | Hex Code | Description |
| :--- | :--- | :--- |
| **Primary** | `#65A30D` | **Deep Lime**. Darker lime for contrast against light backgrounds. |
| **Background** | `#FFFFFF` | Pure White. |
| **Surface** | `#F8FAFC` | Slate 50. Cards and panels. |
| **Surface Variant** | `#E2E8F0` | Slate 200. Secondary containers. |
| **Text** | `#0F172A` | Slate 900. Main text. |
| **Text Secondary** | `#64748B` | Slate 500. Subtitles. |

---

## 📱 UI Style & Components

### 1. **Map-First Interface**
*   **Fullscreen Map**: The core experience is the map (`react-native-maps`).
*   **Custom Map Style**: Uses a custom dark JSON style (`src/utils/mapStyles.ts`) to match the app theme.
*   **Floating Elements**: Controls are **Floating Action Buttons (FABs)** or semi-transparent overlays on top of the map.

### 2. **Navigation & Layout**
*   **Stack & Tabs**: Uses standard native navigation.
*   **Safe Areas**: layout respects notch/dynamic island using `react-native-safe-area-context`.
*   **Drawers**: Uses custom bottom-sheet style drawers (e.g., `MemberDrawer`) for managing lists without leaving the context.

### 3. **Visual Elements**
*   **Icons**: **Lucide React Native**. Consistent stroke-based icons.
*   **Gradients**: `expo-linear-gradient` is used for high-emphasis buttons (e.g., "Send" in Chat, "Me" bubbles).
*   **Status Indicators**:
    *   **Online**: Green Dot / Ring.
    *   **Offline/Error**: Red/Grey indicators.
*   **Feedback**: Haptic feedback (Vibration) used for alerts and significant actions.

### 4. **Typography**
*   **Font Family**: System Default (San Francisco on iOS, Roboto on Android).
*   **Headings**: Bold, Uppercase often used for Screen Titles (e.g., "GROUP CHAT", "RIDE CODE").
*   **Readability**: High contrast text colors ensures readability even in direct sunlight or night mode.
