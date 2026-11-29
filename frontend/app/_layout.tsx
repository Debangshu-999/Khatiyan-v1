import { useEffect } from "react";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { RememberOwnerProperty } from "@/features/owner/remember-owner-property";
import { StatusBar } from "expo-status-bar";
import { View } from "react-native";
import { Provider } from "react-redux";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { initialWindowMetrics, SafeAreaProvider } from "react-native-safe-area-context";

import { loadSession } from "@/auth/session-storage";
import { AppFailureOverlay, ScreenBoundary } from "@/components/load-failed";
import { ScreenErrorFallback } from "@/components/screen-error-fallback";
import { useBlurInputOnOutsideTap } from "@/components/blur-input-on-outside-tap";
import { ToastProvider } from "@/components/toast";
import { SessionExpiryGuard } from "@/features/auth/session-expiry-guard";
import { PushNotificationHandling } from "@/features/notifications/push-handling";
import { loadAppSettings, pinnedOwnerModulesForUser, themeModeForUser } from "@/config/app-settings-storage";
import { useAppDispatch } from "@/store/hooks";
import { setActiveAccount } from "@/store/slices/account-slice";
import { setThemeMode } from "@/store/slices/app-config-slice";
import { markSessionHydrated, setSession } from "@/store/slices/auth-slice";
import { setPinnedOwnerModules } from "@/store/slices/owner-pins-slice";
import { store } from "@/store/store";
import { startTracker } from "@/features/analytics/tracker";
import { useAppFonts } from "@/theme/use-app-fonts";
import { useTheme } from "@/theme/use-theme";

// Keep the native splash (the logo) up until the typefaces are in, instead of
// hiding it on the first frame and showing a blank screen while they load.
// Global scope and not awaited, as Expo documents: called any later, the splash
// may already be gone.
void SplashScreen.preventAutoHideAsync();

function ThemedRootStack() {
  const dispatch = useAppDispatch();
  const { colors, isDark } = useTheme();
  const fontsLoaded = useAppFonts();
  const blurInputOnOutsideTap = useBlurInputOnOutsideTap();

  useEffect(() => {
    let mounted = true;

    Promise.all([loadSession(), loadAppSettings()])
      .then(([session, settings]) => {
        if (!mounted) {
          return;
        }

        const hydratedThemeMode = themeModeForUser(settings, session?.user?.id);
        if (hydratedThemeMode) {
          dispatch(setThemeMode(hydratedThemeMode));
        } else if (session?.user) {
          dispatch(setThemeMode("light"));
        }

        if (session?.user) {
          dispatch(setPinnedOwnerModules(pinnedOwnerModulesForUser(settings, session.user.id)));
        } else {
          dispatch(setPinnedOwnerModules([]));
        }

        if (settings.activeAccount) {
          dispatch(setActiveAccount(settings.activeAccount));
        }

        if (session?.accessToken && session.user) {
          dispatch(setSession(session));
        }
      })
      .finally(() => {
        if (mounted) {
          dispatch(markSessionHydrated());
        }
      });

    return () => {
      mounted = false;
    };
  }, [dispatch]);

  // Sends what the last run left in the tracker's queue (2026-10-18).
  useEffect(() => {
    startTracker();
  }, []);

  // From here the loading screen in app/index.tsx carries the same logo on the
  // same background, so the hand-off does not show.
  useEffect(() => {
    if (fontsLoaded) {
      void SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  // Hold on a plain background (under the splash) until the typefaces are in.
  // Rendering first and reflowing when they land flashes the whole app on every
  // cold start.
  if (!fontsLoaded) {
    return <View style={{ backgroundColor: colors.background, flex: 1 }} />;
  }

  return (
    // Tapping outside a field takes the focus, and the cursor, off it app-wide.
    <View {...blurInputOnOutsideTap} style={{ backgroundColor: colors.background, flex: 1 }}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {/* Above the navigator so it can announce an expiry from any screen. */}
      <SessionExpiryGuard />
      {/* Push: banners while open, taps open the feed, token refresh. */}
      <PushNotificationHandling />
      {/* Opens on the property last selected (user, 2026-11-14). */}
      <RememberOwnerProperty />
      <Stack
        screenLayout={({ children }) => <ScreenBoundary>{children}</ScreenBoundary>}
        screenOptions={{
          // A short native fade for normal push/pop; explicit modal animations
          // below retain their own motion. Android's native fade is 150ms;
          // animationDuration gives iOS the same quick feel instead of 500ms.
          animation: "fade",
          animationDuration: 160,
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.background },
          headerTitleStyle: { color: colors.ink },
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="auth" options={{ headerShown: false }} />
        <Stack.Screen name="account-select" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        {/* The conversation draws its own header, with the other party's
            name in it. Without this the stack falls back to the default
            header and titles the screen "chat/[threadId]". */}
        <Stack.Screen name="chat/[threadId]" options={{ headerShown: false }} />
        <Stack.Screen name="my-enquiries" options={{ headerShown: false }} />
        <Stack.Screen name="my-visits" options={{ headerShown: false }} />
        <Stack.Screen name="saved-properties" options={{ headerShown: false }} />
        <Stack.Screen name="owner-tenancy" options={{ headerShown: false }} />
        <Stack.Screen name="owner-action-center" options={{ headerShown: false }} />
        <Stack.Screen name="owner-quick-actions" options={{ headerShown: false }} />
        <Stack.Screen name="owner-onboard-tenant" options={{ headerShown: false }} />
        <Stack.Screen name="owner-agreement-preview" options={{ headerShown: false }} />
        <Stack.Screen name="owner-active-tenancy-detail" options={{ headerShown: false }} />
        <Stack.Screen name="tenant-profile" options={{ headerShown: false }} />
        <Stack.Screen name="owner-billing" options={{ headerShown: false }} />
        <Stack.Screen name="owner-analytics/[division]" options={{ headerShown: false }} />
        <Stack.Screen name="owner-payment-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-payment-claims" options={{ headerShown: false }} />
        <Stack.Screen name="owner-payment-details" options={{ headerShown: false }} />
        <Stack.Screen name="owner-tenant-bills" options={{ headerShown: false }} />
        <Stack.Screen name="owner-upcoming-cycles" options={{ headerShown: false }} />
        <Stack.Screen name="owner-deposit-manager" options={{ animation: "fade", headerShown: false }} />
        <Stack.Screen name="owner-deposit-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-exit-requests" options={{ headerShown: false }} />
        <Stack.Screen name="owner-exit-request-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-exits-today" options={{ headerShown: false }} />
        <Stack.Screen name="owner-stay-outs" options={{ headerShown: false }} />
        <Stack.Screen name="tenancy-stay-outs" options={{ headerShown: false }} />
        <Stack.Screen name="tenancy-tools" options={{ headerShown: false }} />
        <Stack.Screen name="concerns-closed" options={{ headerShown: false }} />
        <Stack.Screen name="tenancy-request-desk" options={{ headerShown: false }} />
        <Stack.Screen name="tenancy-damages" options={{ headerShown: false }} />
        <Stack.Screen name="owner-payments-today" options={{ headerShown: false }} />
        <Stack.Screen name="owner-move-ins-today" options={{ headerShown: false }} />
        <Stack.Screen name="owner-concerns-today" options={{ headerShown: false }} />
        <Stack.Screen name="owner-leads-insights" options={{ headerShown: false }} />
        <Stack.Screen name="owner-service-balance" options={{ headerShown: false }} />
        <Stack.Screen name="owner-service-balance-transactions" options={{ headerShown: false }} />
        <Stack.Screen name="owner-food" options={{ headerShown: false }} />
        <Stack.Screen name="owner-food-menu" options={{ headerShown: false }} />
        <Stack.Screen name="owner-food-forecast" options={{ headerShown: false }} />
        <Stack.Screen name="owner-meal-scan" options={{ headerShown: false }} />
        <Stack.Screen name="owner-meal-attendance" options={{ headerShown: false }} />
        <Stack.Screen name="owner-meal-attendance-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-meal-ratings" options={{ headerShown: false }} />
        <Stack.Screen name="owner-room-change-requests" options={{ headerShown: false }} />
        <Stack.Screen name="owner-room-change-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-edit-property" options={{ headerShown: false }} />
        <Stack.Screen name="owner-property" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-settings" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-payment-setup" options={{ headerShown: false }} />
        <Stack.Screen name="owner-bookings" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-detail" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-tokens" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-confirmed" options={{ headerShown: false }} />
        <Stack.Screen name="my-bookings" options={{ headerShown: false }} />
        <Stack.Screen name="my-booking-detail" options={{ headerShown: false }} />
        <Stack.Screen name="booking-request" options={{ headerShown: false }} />
        <Stack.Screen name="owner-manage-listing" options={{ headerShown: false }} />
        <Stack.Screen name="owner-listing-preview" options={{ headerShown: false }} />
        <Stack.Screen name="owner-property-visits" options={{ headerShown: false }} />
        <Stack.Screen name="owner-room-types" options={{ headerShown: false }} />
        <Stack.Screen name="owner-add-rooms" options={{ headerShown: false }} />
        <Stack.Screen name="owner-edit-room" options={{ headerShown: false }} />
        <Stack.Screen name="owner-register-property" options={{ headerShown: false }} />
        <Stack.Screen name="owner-rooms" options={{ headerShown: false }} />
        <Stack.Screen name="owner-vacancy-finder" options={{ animation: "fade", headerShown: false }} />
        <Stack.Screen name="owner-expenses" options={{ animation: "fade", headerShown: false }} />
        <Stack.Screen name="owner-pnl" options={{ animation: "fade", headerShown: false }} />
        <Stack.Screen name="owner-local-places" options={{ headerShown: false }} />
        <Stack.Screen name="owner-nearby-places" options={{ headerShown: false }} />
        <Stack.Screen name="owner-add-manager" options={{ headerShown: false }} />
        <Stack.Screen name="owner-staff" options={{ headerShown: false }} />
        <Stack.Screen name="owner-manager-details" options={{ headerShown: false }} />
        <Stack.Screen name="owner-edit-manager" options={{ headerShown: false }} />
        <Stack.Screen name="owner-staff-member" options={{ headerShown: false }} />
        <Stack.Screen name="owner-end-employment-confirm" options={{ headerShown: false }} />
        <Stack.Screen name="owner-team-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-manager-permissions" options={{ headerShown: false }} />
        <Stack.Screen name="owner-tenancy-agreement" options={{ headerShown: false }} />
        <Stack.Screen name="owner-exit-policies" options={{ headerShown: false }} />
        <Stack.Screen name="owner-damages" options={{ headerShown: false }} />
        <Stack.Screen name="owner-end-tenancy" options={{ headerShown: false }} />
        <Stack.Screen name="owner-board" options={{ headerShown: false }} />
        <Stack.Screen name="owner-notices" options={{ headerShown: false }} />
        <Stack.Screen name="owner-upcoming-notices" options={{ headerShown: false }} />
        <Stack.Screen name="owner-nudges" options={{ headerShown: false }} />
        <Stack.Screen name="nudges" options={{ headerShown: false }} />
        <Stack.Screen name="owner-enquiries" options={{ headerShown: false }} />
        <Stack.Screen name="owner-visits" options={{ headerShown: false }} />
        <Stack.Screen name="owner-leads" options={{ headerShown: false }} />
        <Stack.Screen name="owner-lead-detail" options={{ headerShown: false }} />
        <Stack.Screen name="owner-visits-earlier" options={{ headerShown: false }} />
        <Stack.Screen name="owner-visits-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-roll-call" options={{ headerShown: false }} />
        <Stack.Screen name="owner-roll-call-settings" options={{ headerShown: false }} />
        <Stack.Screen name="owner-external-visit" options={{ headerShown: false }} />
        <Stack.Screen name="owner-booking-onboarding" options={{ headerShown: false }} />
        <Stack.Screen name="owner-external-booking" options={{ headerShown: false }} />
        <Stack.Screen name="owner-notice-detail" options={{ headerShown: false }} />
        <Stack.Screen name="owner-notice-create" options={{ headerShown: false }} />
        <Stack.Screen name="owner-concerns" options={{ headerShown: false }} />
        <Stack.Screen name="owner-concern-monitor" options={{ headerShown: false }} />
        <Stack.Screen name="owner-concern-history" options={{ headerShown: false }} />
        <Stack.Screen name="owner-concern-detail" options={{ headerShown: false }} />
        <Stack.Screen name="concern-detail" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen
          name="notifications-feed"
          options={{
            animation: "fade",
            contentStyle: { backgroundColor: "transparent" },
            headerShown: false,
            presentation: "transparentModal",
          }}
        />
        <Stack.Screen
          name="notifications-older"
          options={{
            // Overrides the stack's slide_from_left: this screen is reached by
            // pulling a sleeve upward, and the transition continues that motion.
            animation: "slide_from_bottom",
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="concerns"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="create-concern"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-deposit"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-billing-cycle"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-bills"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-billing-history"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-request-history"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-past-requests"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-exit-request"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-agreement-view"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="move-in-checklist"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="owner-resolve-dispute"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="owner-record-damage"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="owner-electricity"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="tenancy-room-change-request"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="property-board"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen
          name="property-notices"
          options={{
            headerShown: false,
            presentation: "card",
          }}
        />
        <Stack.Screen name="tenancy-food" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="report-problem" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="verify-aadhaar" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen name="tenancy-food-menu" options={{ headerShown: false, presentation: "card" }} />
        <Stack.Screen
          name="account-settings"
          options={{
            animation: "fade",
            contentStyle: { backgroundColor: "transparent" },
            headerShown: false,
            presentation: "transparentModal",
          }}
        />
      </Stack>
      <AppFailureOverlay />
    </View>
  );
}

/**
 * Expo Router renders this instead of unwinding to a crash when any route below
 * throws while rendering. Without it a single bad field takes down the whole app
 * and the user's only recourse is force-quitting.
 */
export { ScreenErrorFallback as ErrorBoundary };

export default function RootLayout() {
  return (
    <Provider store={store}>
      {/* Outermost, because gesture-handler's Android implementation only sees
          touches inside this view. The sheet's pull-to-dismiss is the first
          thing in the app to use it, and without this the gesture silently
          never fires there — no error, just nothing happening. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider initialMetrics={initialWindowMetrics}>
          <ToastProvider>
            <ThemedRootStack />
          </ToastProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Provider>
  );
}
