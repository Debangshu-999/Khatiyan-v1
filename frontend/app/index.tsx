import { useEffect, useState } from "react";
import { Redirect } from "expo-router";

import { BrandLoadingScreen } from "@/components/brand-logo";
import { loadAppSettings } from "@/config/app-settings-storage";
import { useAppSelector } from "@/store/hooks";

export default function IndexRoute() {
  const auth = useAppSelector((state) => state.auth);
  // A fresh install opens on sign-up, one that has signed up or in on sign-in (user, 2026-11-28).
  const [onboarding, setOnboarding] = useState<"loading" | "seen" | "new">("loading");

  useEffect(() => {
    let mounted = true;
    void loadAppSettings().then((settings) => {
      if (mounted) {
        setOnboarding(settings.hasSignedIn || settings.hasSeenGetStarted ? "seen" : "new");
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  if (!auth.hydrated || onboarding === "loading") {
    return <BrandLoadingScreen />;
  }

  if (auth.accessToken) {
    return <Redirect href="/(tabs)" />;
  }

  return <Redirect href={onboarding === "new" ? "/auth?mode=signup" : "/auth"} />;
}
