import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, Dimensions, Easing, Modal, Platform, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSegments } from "expo-router";
import { useTabBarHidden } from "@/components/tab-bar-visibility";
import { Check, X } from "lucide-react-native";

import { AnimatedPressable } from "@/components/animated-pressable";
import { useBottomBarHeight } from "@/components/bottom-bar-store";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * What a toast is telling you: it worked, it failed, or it did not happen.
 *
 * <p>Three, not four. "Info" was the old fourth and was doing nothing useful —
 * it was the DEFAULT, so every untyped `toast.show(msg)` landed there, which
 * meant "Could not create the category." rendered in calm blue with a tick-
 * adjacent icon. Anything worth interrupting someone for is one of these three.
 */
export type ToastTone = "ok" | "error" | "warning";

/** Legacy names kept so 150-odd call sites did not all have to change at once. */
type ToastType = ToastTone | "success" | "info";

type ToastItem = { id: string; tone: ToastTone; message: string };

function normalizeTone(type: ToastType): ToastTone {
  if (type === "success") {
    return "ok";
  }
  // Everything the old code called "info" was really "this did not happen":
  // dark mode paused, chat not built yet, settings unavailable.
  if (type === "info") {
    return "warning";
  }
  return type;
}

/**
 * Classifies a message that arrived without a tone.
 *
 * <p>Five screens had grown their own regex for this — each with a different
 * word list, so the same sentence could toast green on one screen and red on
 * another. This is that heuristic, once.
 *
 * <p>It is a fallback, not the mechanism: a caller that KNOWS the outcome should
 * say so. It exists because a bare `show(message)` otherwise defaults to
 * something, and defaulting to "fine" is the wrong way to be wrong.
 */
export function classifyToast(message: string): ToastTone {
  const text = message.trim().toLowerCase();

  if (/could not|cannot|can.t|unable|failed|invalid|error|not allowed|denied|no report|not finalized/.test(text)) {
    return "error";
  }

  // Imperatives are anchored to the START. Unanchored, "choose" matched
  // "Manager assigned. Now choose their access." and turned a success amber.
  if (/^(enter|choose|select|add|open|write|pick|set|allow) /.test(text)) {
    return "warning";
  }

  // Nothing failed, but nothing happened either.
  if (/not available|coming soon|not yet|paused|will be enabled|still loading|already have|already exists|is required/.test(text)) {
    return "warning";
  }

  return "ok";
}

type ToastContextValue = {
  /** Tone omitted means "classify it for me" — see {@link classifyToast}. */
  show: (message: string, type?: ToastType) => void;
  ok: (message: string) => void;
  error: (message: string) => void;
  warning: (message: string) => void;
  /** @deprecated use ok. */
  success: (message: string) => void;
  /** @deprecated use warning. */
  info: (message: string) => void;
  dismiss: (id: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const AUTO_DISMISS_MS = 3000;

/** The bottom tab bar's row, over the home-indicator inset (app/(tabs)/_layout.tsx). */
const TAB_BAR_HEIGHT = 60;

/**
 * A solid banner per type (user, 2026-11-27, after a job app's toast): teal when
 * it worked, red when it failed, amber when it did not happen. The same in both
 * themes, white text on each.
 */
const TOAST_FILL: Record<ToastTone, string> = {
  ok: "#14A88C",
  error: "#DC3B42",
  warning: "#D97706",
};
const MAX_TOASTS = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissAll = useCallback(() => setToasts([]), []);

  const dismiss = useCallback((id: string) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((message: string, type?: ToastType) => {
    const trimmed = message?.trim();
    if (!trimmed) {
      return;
    }
    const tone = type ? normalizeTone(type) : classifyToast(trimmed);
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    // Keep only the most recent toasts so a burst can't fill the screen.
    setToasts((current) => [...current, { id, message: trimmed, tone }].slice(-MAX_TOASTS));
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      dismiss,
      error: (message) => show(message, "error"),
      info: (message) => show(message, "warning"),
      ok: (message) => show(message, "ok"),
      show,
      success: (message) => show(message, "ok"),
      warning: (message) => show(message, "warning"),
    }),
    [dismiss, show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* Mounted only while there is a toast, not merely hidden.
          <p>On web this is what puts a toast in FRONT of an open sheet. React
          Native Web's Modal creates its portal div the first time the component
          renders and appends it to document.body, and those divs are all
          position:fixed with no z-index — so the one appended LAST paints on
          top. Left permanently mounted, this viewport's div was appended at app
          start, before any sheet's, and every confirmation fired from inside a
          sheet landed behind its dim. Mounting on demand appends it after
          whatever is already open.
          <p>Native was already right, for the same reason by a different
          mechanism: an Android Modal shows its window when it becomes visible,
          which is after the sheet's. */}
      {toasts.length > 0 ? (
        <ToastViewport onDismiss={dismiss} onDismissAll={dismissAll} toasts={toasts} />
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}

/**
 * Where toasts are painted.
 *
 * <p>Inside a Modal of its own, not simply at the top of the tree. On Android a
 * React Native Modal is a separate native WINDOW, so anything rendered in the
 * app's own window — however high its zIndex or elevation — paints UNDERNEATH
 * an open sheet or dialog. Every confirmation fired from inside a sheet was
 * landing behind it and was never seen. Only another Modal sits above one.
 *
 * <p>That window is full-screen and, being a native window, takes every touch
 * inside it — {@code pointerEvents} cannot give them back, because the grab
 * happens at the OS level before React Native sees it. So rather than let taps
 * vanish for the three seconds a toast is up, the backdrop CLEARS the toasts.
 * A tap while one is showing dismisses it and the next tap lands normally,
 * which is the behaviour a reader already expects from a toast.
 *
 * <p>The provider mounts this only while the queue has something in it, so
 * there is never an empty window — and its touch grab — sitting over the app.
 * Mounting on demand is also what keeps a toast in front of an open sheet on
 * web, where stacking is decided by the order portals were appended to the
 * document rather than by which window was shown last.
 */
function ToastViewport({
  onDismiss,
  onDismissAll,
  toasts,
}: {
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
  toasts: ToastItem[];
}) {
  const insets = useSafeAreaInsets();
  // Just above the tab bar where it shows, else just above the screen's edge (user, 2026-11-27).
  // A screen inside a tab can take the bar away (the unsigned Tenancy tab, 2026-11-28).
  const tabBarHidden = useTabBarHidden();
  const overTabBar = useSegments()[0] === "(tabs)" && !tabBarHidden;
  // Just above a screen's pinned footer, which already clears the tab bar and the inset.
  const footerHeight = useBottomBarHeight();
  // The toast window is a little short on its first frame: Android grows it to the
  // whole screen a frame later, for the translucent system bars. A toast laid out
  // then sat that much too high and dropped into place as it faded in (user,
  // 2026-11-28). So the toasts wait, unseen, until the window has its real height,
  // and only then rise from below. A short fallback covers a window that never
  // reports the expected height (split screen), so no toast is held back for good.
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const fallback = setTimeout(() => setSettled(true), 160);
    return () => clearTimeout(fallback);
  }, []);
  const fullHeight = Dimensions.get(Platform.OS === "android" ? "screen" : "window").height;

  return (
    <Modal
      animationType="none"
      // The hardware back button clears the toasts rather than doing nothing,
      // for the same reason the backdrop does.
      navigationBarTranslucent onRequestClose={onDismissAll}
      statusBarTranslucent
      transparent
      visible={toasts.length > 0}
    >
      <Pressable
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(event) => {
          if (Math.abs(event.nativeEvent.layout.height - fullHeight) <= 2) setSettled(true);
        }}
        onPress={onDismissAll}
        style={{ flex: 1 }}
      >
        <View
          pointerEvents="box-none"
          style={{
            gap: spacing.sm,
            bottom: footerHeight > 0 ? footerHeight + spacing.sm : insets.bottom + (overTabBar ? TAB_BAR_HEIGHT + spacing.sm : spacing.sm + 4),
            left: spacing.sm,
            position: "absolute",
            right: spacing.sm,
          }}
        >
          {toasts.map((toast) => (
            <ToastCard key={toast.id} onDismiss={onDismiss} ready={settled} toast={toast} />
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

function ToastCard({ toast, onDismiss, ready }: { toast: ToastItem; onDismiss: (id: string) => void; ready: boolean }) {
  const { fonts } = useTheme();
  const anim = useRef(new Animated.Value(0)).current;
  const closingRef = useRef(false);

  const close = useCallback(() => {
    if (closingRef.current) {
      return;
    }
    closingRef.current = true;
    Animated.timing(anim, {
      duration: 180,
      easing: Easing.in(Easing.cubic),
      toValue: 0,
      useNativeDriver: true,
    }).start(() => onDismiss(toast.id));
  }, [anim, onDismiss, toast.id]);

  useEffect(() => {
    // Held at the start, unseen, until the toast window has settled (see ToastViewport).
    if (!ready) return undefined;
    Animated.timing(anim, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
      toValue: 1,
      useNativeDriver: true,
    }).start();
    const timer = setTimeout(close, AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [anim, close, ready]);

  // Rises gently from below into place, and sinks back the same way when it goes.
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [32, 0] });

  return (
    <Animated.View style={{ opacity: anim, transform: [{ translateY }] }}>
      <AnimatedPressable
        accessibilityLabel={`${toast.message} Tap to dismiss.`}
        accessibilityRole="button"
        onPress={close}
        style={{
          alignItems: "center",
          backgroundColor: TOAST_FILL[toast.tone],
          borderCurve: "continuous",
          borderRadius: 10,
          flexDirection: "row",
          gap: spacing.sm + 2,
          minHeight: 54,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm + 2,
          shadowColor: "#000000",
          shadowOffset: { height: 4, width: 0 },
          shadowOpacity: 0.18,
          shadowRadius: 10,
          elevation: 6,
        }}
      >
        <ToastMark tone={toast.tone} />
        <Text style={{ color: "#FFFFFF", flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 15, lineHeight: 21 }}>
          {toast.message}
        </Text>
      </AnimatedPressable>
    </Animated.View>
  );
}

/** A white disc with the type's mark in its colour: a tick, a cross or a "!". */
function ToastMark({ tone }: { tone: ToastTone }) {
  const { fonts } = useTheme();
  const fill = TOAST_FILL[tone];
  return (
    <View style={{ alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 999, height: 26, justifyContent: "center", width: 26 }}>
      {tone === "ok" ? (
        <Check color={fill} size={16} strokeWidth={3.2} />
      ) : tone === "error" ? (
        <X color={fill} size={16} strokeWidth={3.2} />
      ) : (
        <Text style={{ color: fill, fontFamily: fonts.sansBold, fontSize: 17, lineHeight: 20 }}>!</Text>
      )}
    </View>
  );
}
