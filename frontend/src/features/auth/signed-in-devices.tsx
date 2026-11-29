import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import { Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import type { LucideProps } from "lucide-react-native";

import { LoadFailedCard, loadFailure } from "@/components/load-failed";
import { WrapTitle } from "@/components/wrap-title";
import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { Divider } from "@/components/divider";
import { AccountSessionListSkeleton } from "@/components/skeletons/account";
import { useToast } from "@/components/toast";
import { ConfirmDialog } from "@/features/owner/owner-ui";
import { GlobeArt, LaptopArt, MonitorArt, PhoneArt, TabletArt } from "@/features/account/settings-art";
import { errorMessage } from "@/features/forms/server-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { useAppSelector } from "@/store/hooks";
import { useListSessionsQuery, useRevokeSessionMutation, type UserSession } from "@/store/services/auth-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";

/**
 * Where this account is signed in, and a way to end any of it.
 *
 * <p>The current device shows "This device" instead of a button. The server
 * refuses to revoke the caller's own session anyway — signing yourself out is a
 * different action with different consequences — so this is the UI agreeing with
 * a rule that is enforced either way, not the rule itself.
 */
export function SignedInDevices() {
  const { colors, type } = useTheme();
  const toast = useToast();
  // Sessions change on OTHER devices, so a cached list goes stale without
  // anything happening here to invalidate it. Re-asked whenever this screen is
  // mounted or refocused; pull-to-refresh clears the tag as well.
  const sessionsQuery = useListSessionsQuery(undefined, {
    refetchOnFocus: true,
    refetchOnMountOrArgChange: true,
  });
  const { refetch } = sessionsQuery;
  // RTK Query refetchOnFocus watches the APP regaining focus, not this screen.
  // Walking back here from another screen never leaves the foreground, so
  // without this the list is whatever it was when the screen last mounted.
  useFocusEffect(
    useCallback(() => {
      void refetch();
    }, [refetch]),
  );

  const [revokeSession, revokeState] = useRevokeSessionMutation();
  const [pending, setPending] = useState<UserSession | null>(null);
  // Refusals here come from the server — a session already gone, or the
  // caller's own. Nothing on screen to correct, so they interrupt.
  const opErrors = useFormErrors<never>();

  // This device first, whatever order the server returned. The countdown above
  // the list describes THIS session, and it only reads as belonging to the top
  // row if the top row is the one it is talking about.
  const sessions = useMemo(() => {
    const all = sessionsQuery.data ?? [];
    return [...all].sort((left, right) => Number(right.current) - Number(left.current));
  }, [sessionsQuery.data]);

  async function confirmRevoke() {
    const target = pending;
    setPending(null);
    if (!target) {
      return;
    }
    try {
      await revokeSession(target.id).unwrap();
      toast.success(`${target.deviceLabel ?? "That device"} was signed out.`);
    } catch (caught) {
      opErrors.failFromServer(errorMessage(caught) || "Could not sign that device out. Try again.");
    }
  }

  const loadFailed = loadFailure(sessionsQuery);
  if (loadFailed) {
    return <LoadFailedCard error={loadFailed.error} onReload={loadFailed.reload} />;
  }

  return (
    <View style={{ gap: spacing.sm }}>
      {sessionsQuery.isLoading ? <AccountSessionListSkeleton /> : null}

      {!sessionsQuery.isLoading && sessions.length === 0 ? (
        <Card>
          <Text style={[type.description, { color: colors.muted }]}>
            No other devices are signed in.
          </Text>
        </Card>
      ) : null}

      {/* One card holding every active session, a line between each (user, 2026-11-08). */}
      {sessions.length > 0 ? (
        <Card>
          {/* The count sits beside the heading now, as a pill (user, 2026-11-28). */}
          {sessions.map((session, index) => (
            <View key={session.id} style={{ gap: spacing.md }}>
              {/* Under the text, not the icon, as the settings rows (user, 2026-11-27). */}
              {index > 0 ? <Divider style={{ marginLeft: DEVICE_ART + spacing.md }} /> : null}
              <DeviceRow
                busy={revokeState.isLoading}
                onSignOut={() => setPending(session)}
                session={session}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {pending ? (
        <ConfirmDialog
          confirmLabel="Sign out"
          destructive
          message={`${pending.deviceLabel ?? "That device"} will need to sign in again.`}
          onCancel={() => setPending(null)}
          onConfirm={() => void confirmRevoke()}
          title="Sign out this device?"
        />
      ) : null}

      {opErrors.serverError ? (
        <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} />
      ) : null}
    </View>
  );
}

function DeviceRow({
  busy,
  onSignOut,
  session,
}: {
  busy: boolean;
  onSignOut: () => void;
  session: UserSession;
}) {
  const { colors, type } = useTheme();
  const DeviceIcon = iconFor(session.platform);

  return (
    <View>
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
        <DeviceIcon size={DEVICE_ART} />

        <View style={{ flex: 1, gap: 2 }}>
          <WrapTitle style={[type.bodyStrong, { color: colors.ink }]}>
            {session.deviceLabel ?? "Unknown device"}
          </WrapTitle>
          <Text style={[type.description, { color: colors.muted }]}>
            {session.current ? "Active now" : `Signed in ${formatRelative(session.createdAt)}`}
          </Text>
        </View>

        {/* Nothing on this device's row (user, 2026-11-27): "Active now" says it. */}
        {session.current ? null : (
          <AnimatedPressable
            accessibilityLabel={`Sign out ${session.deviceLabel ?? "this device"}`}
            accessibilityRole="button"
            disabled={busy}
            onPress={onSignOut}
            style={{
              alignItems: "center",
              backgroundColor: colors.danger,
              borderRadius: 999,
              justifyContent: "center",
              opacity: busy ? 0.5 : 1,
              paddingHorizontal: spacing.md,
              paddingVertical: 7,
            }}
          >
            {/* Literal white, not colors.onPrimary: that token is near-black in
                the dark theme and would vanish into the red fill. */}
            <Text style={[type.action, { color: "#FFFFFF" }]}>
              Sign Out
            </Text>
          </AnimatedPressable>
        )}
      </View>
    </View>
  );
}

/**
 * The glyph for a device, chosen by form factor rather than OS — "android" says
 * nothing about whether the thing in someone's hand is a phone or a tablet.
 *
 * <p>Falls back to the phone for anything unrecognised, including the raw
 * `Platform.OS` values older sessions were recorded with.
 */
function iconFor(platform: string | null): ComponentType<LucideProps> {
  switch (platform) {
    case "web":
      return GlobeArt;
    case "tablet":
      return TabletArt;
    case "desktop":
    case "tv":
      return MonitorArt;
    case "macos":
    case "windows":
      return LaptopArt;
    default:
      return PhoneArt;
  }
}

/** The colour device art's size, the same as the settings rows' icons. */
const DEVICE_ART = 36;


function formatRelative(iso: string) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} h ago`;
  }
  return new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" })
    .format(new Date(iso));
}

/**
 * How many sessions are active, as a small outlined pill beside the Active
 * sessions heading (user, 2026-11-28). Reads the same cached list as the card.
 */
export function SessionCountPill() {
  const { colors, fonts } = useTheme();
  const { data } = useListSessionsQuery(undefined);
  const count = data?.length ?? 0;
  if (count === 0) return null;
  return (
    <View style={{ backgroundColor: colors.surfaceSunken, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
      <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 11.5 }}>
        {count === 1 ? "1 active session" : `${count} active sessions`}
      </Text>
    </View>
  );
}
