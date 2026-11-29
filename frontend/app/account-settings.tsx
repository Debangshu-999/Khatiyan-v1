import Constants from "expo-constants";
import { ModalTitle } from "@/components/modal-title";
import { SectionHeading } from "@/components/section-heading";
import { formatIndianPhone } from "@/features/owner/phone-display";
import { CenterModal } from "@/components/center-modal";
import { SheetShell } from "@/components/sheet-shell";
import type { ComponentType, PropsWithChildren, ReactNode } from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePullRefreshed } from "@/lib/pull-refresh";
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppTextInput } from "@/components/app-text-input";
import { CodeField } from "@/features/auth/auth-ui";
import {
  AlertTriangle,
  BadgeCheck,
  ChevronRight,
  Fingerprint,
  Info,
  X,
  type LucideProps,
} from "lucide-react-native";
import {
  AddressLabelArt,
  AppMarkArt,
  BellArt,
  BirthdayLabelArt,
  BugArt,
  EnvelopeArt,
  GenderLabelArt,
  KeypadArt,
  MoonArt,
  PostcodeLabelArt,
  ShieldKeyArt,
} from "@/features/account/settings-art";
import { router } from "expo-router";
import { BADGE_EDIT_WARNING, badgeAtRisk } from "@/features/account/verified-tenant-edits";
import { LinearGradient } from "expo-linear-gradient";

import { saveSession } from "@/auth/session-storage";
import { AnimatedPressable } from "@/components/animated-pressable";
import { AppSwitch } from "@/components/app-switch";
import { BloomModalShell } from "@/components/bloom-modal-shell";
import { useToast } from "@/components/toast";
import { Card } from "@/components/card";
import { Divider } from "@/components/divider";
import { Skeleton } from "@/components/skeletons";
import { AccountDeviceAlertSkeleton, AccountIdentityFieldsSkeleton } from "@/components/skeletons/account";
import { SessionCountPill, SignedInDevices } from "@/features/auth/signed-in-devices";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { AlertModal } from "@/components/alert-modal";
import { classifyToast } from "@/components/toast";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { HowItWorksSheet, type HowItWorksStep } from "@/components/how-it-works-sheet";
import { AnimatedKeyboardAvoidingView, useKeyboardRoom } from "@/components/use-keyboard-inset";
import { requestNotificationDeviceRegistration } from "@/features/notifications/device-registration";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import {
  useChangePinMutation,
  useConfirmPinResetMutation,
  useGetEmailRecoveryStatusQuery,
  useRequestPinResetMutation,
  useGetMyIdentityQuery,
  useUpdateMyIdentityMutation,
  useUpdateProfileMutation,
  useUpdateRecoveryEmailMutation,
  useVerifyOtpMutation,
  type Gender,
  type TokenResponse,
} from "@/store/services/auth-api";
import {
  useDeactivateDeviceMutation,
  useListMyDevicesQuery,
  useRegisterDeviceMutation,
} from "@/store/services/notification-api";
import { setRegisteredDeviceTokenId, setSession } from "@/store/slices/auth-slice";
import { DateOfBirthField } from "@/features/account/date-of-birth-field";
import { GenderPicker } from "@/features/account/gender-picker";
import { ActionButton, ConfirmDialog, FormInput, NoticeBar } from "@/features/owner/owner-ui";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";

type PinModalMode = "change" | "forgot";
type PinFlowStep = "details" | "otp" | "pin";

export default function AccountSettingsScreen() {
  const dispatch = useAppDispatch();
  const { colors, fonts, type } = useTheme();
  const auth = useAppSelector((state) => state.auth);
  // Whether a verified ID settled the name, for the tick on the card (user, 2026-11-28).
  const identityQuery = useGetMyIdentityQuery();
  const activeAccount = useAppSelector((state) => state.account.activeAccount);
  // The owner side, falling back to the account's own role while the active one resolves.
  const isOwnerAccount = activeAccount === "owner" || (!activeAccount && auth.user?.role === "OWNER");
  const [identityInfoOpen, setIdentityInfoOpen] = useState(false);
  const [pushPending, setPushPending] = useState<boolean | null>(null);
  const phone = auth.user?.phone ?? "";
  const devicesQuery = useListMyDevicesQuery(undefined, { skip: !auth.accessToken });
  const [registerDevice, registerDeviceState] = useRegisterDeviceMutation();
  const [deactivateDevice, deactivateDeviceState] = useDeactivateDeviceMutation();
  const [requestPinReset, requestPinResetState] = useRequestPinResetMutation();
  const [verifyOtp, verifyOtpState] = useVerifyOtpMutation();
  const [confirmPinReset, confirmPinResetState] = useConfirmPinResetMutation();
  const [changePin, changePinState] = useChangePinMutation();
  const toast = useToast();
  const [pinModalMode, setPinModalMode] = useState<PinModalMode | null>(null);
  const emailQuery = useGetEmailRecoveryStatusQuery(undefined, { skip: !auth.accessToken });
  const emailStatus = emailQuery.data;
  const [updateProfile, updateProfileState] = useUpdateProfileMutation();
  const [updateRecoveryEmail, updateRecoveryEmailState] = useUpdateRecoveryEmailMutation();

  const activeDevice = useMemo(() => {
    const devices = devicesQuery.data ?? [];
    if (auth.registeredDeviceTokenId) {
      const currentDevice = devices.find((device) => device.id === auth.registeredDeviceTokenId);
      if (currentDevice?.active) {
        return currentDevice;
      }
    }
    return devices.find((device) => device.active) ?? null;
  }, [auth.registeredDeviceTokenId, devicesQuery.data]);

  const opErrors = useFormErrors<never>();
  async function persistTokenSession(response: TokenResponse) {
    const session = {
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
      user: response.user,
    };
    dispatch(setSession(session));
    await saveSession(session);
  }

  async function handleNotificationToggle(enabled: boolean) {
    // The switch holds the new position until the device list has caught up
    // (user, 2026-11-27). Driven by the list alone, it snapped back while the
    // call and the refetch ran, then jumped forward again.
    setPushPending(enabled);
    try {
      if (enabled) {
        const registration = await requestNotificationDeviceRegistration();
        const response = await registerDevice(registration).unwrap();
        dispatch(setRegisteredDeviceTokenId(response.id));
        await devicesQuery.refetch();
        toast.success("Notifications enabled on this device.");
        return;
      }

      if (activeDevice) {
        await deactivateDevice(activeDevice.id).unwrap();
      }
      dispatch(setRegisteredDeviceTokenId(null));
      await devicesQuery.refetch();
      toast.success("Notifications disabled on this device.");
    } catch (error) {
      opErrors.failFromServer(error instanceof Error ? error.message : "Unable to update notification settings.");
    } finally {
      setPushPending(null);
    }
  }

  // Dark mode is paused while we polish the light UI. Keep the toggle visible
  // but inert, and explain why via a toast instead of flipping the theme.
  function handleThemeToggle() {
    toast.info("Dark mode is paused while we polish the new UI.");
  }

  const pinFlowBusy =
    requestPinResetState.isLoading || verifyOtpState.isLoading || confirmPinResetState.isLoading || changePinState.isLoading;
  const notificationsBusy = pushPending !== null || registerDeviceState.isLoading || deactivateDeviceState.isLoading;
  const notificationsEnabled = pushPending ?? Boolean(activeDevice);

  return (
    <BloomModalShell>
      {(close) => (
        <>
          <ScreenScrollView>
            {/* No eyebrow, no screen header. Both said "settings" above a screen
                whose every section already says what it is, and the title pushed
                the first real control below the fold. The profile card is the top
                of the screen now, and carries the close. */}
            <ProfileCard
              email={emailStatus?.email ?? null}
              emailLoading={emailQuery.isLoading}
              emailVerified={Boolean(emailStatus?.verified)}
              fullName={auth.user?.fullName ?? ""}
              nameVerified={identityQuery.data?.identityVerified === true}
              onClose={close}
              phone={phone}
              photoUrl={auth.user?.profilePhotoUrl ?? null}
            />

            {/* No subheadings or lines between sections (user, 2026-11-08), except the
                Identity card, which keeps its title, with what the details are for behind an i
                on its right, worded for who is reading: a tenant never onboards anyone. */}
            {/* A plain title, as Registered properties on the Account tab, not a heading band
                (user, 2026-11-08). */}
            <View style={{ gap: spacing.sm }}>
              <PlainTitle
                title="Identity"
                trailing={
                <AnimatedPressable
                  accessibilityLabel="What your identity details are for"
                  accessibilityRole="button"
                  hitSlop={10}
                  onPress={() => setIdentityInfoOpen(true)}
                  style={{ alignItems: "center", height: 26, justifyContent: "center", width: 26 }}
                  tapLockMs={0}
                >
                  <Info color={colors.kicker} size={20} strokeWidth={2.4} />
                </AnimatedPressable>
                }
              />
              <IdentityCard />
            </View>
            {identityInfoOpen ? (
              <HowItWorksSheet
                eyebrow="Identity"
                onClose={() => setIdentityInfoOpen(false)}
                steps={isOwnerAccount ? OWNER_IDENTITY_STEPS : TENANT_IDENTITY_STEPS}
                title="How it works"
              />
            ) : null}

              {/* PIN, alerts and display in one Account card (user, 2026-11-28). */}
              <PlainTitle tight title="Account" />
              <Card style={COMPACT_CARD}>
                <SettingsRow
                  icon={KeypadArt}
                  title="Change PIN"
                  description="Use current PIN, verify OTP, then choose a new PIN."
                  onPress={() => setPinModalMode("change")}
                />
                <RowDivider />
                <SettingsRow
                  icon={ShieldKeyArt}
                  title="Forgot PIN"
                  description="Recover with OTP verification and set a fresh PIN."
                  onPress={() => setPinModalMode("forgot")}
                />
                <RowDivider />
                {devicesQuery.isLoading && !devicesQuery.data ? (
                  <AccountDeviceAlertSkeleton />
                ) : (
                  // One line that does not change with the switch (user, 2026-11-27).
                  <PreferenceRow
                    icon={BellArt}
                    title="Push notifications"
                    description="Receive alerts for your account on this phone."
                    right={
                      <AppSwitch
                        accessibilityLabel="Push notifications"
                        disabled={notificationsBusy}
                        onChange={(value) => void handleNotificationToggle(value)}
                        value={notificationsEnabled}
                      />
                    }
                  />
                )}
                <RowDivider />
                <PreferenceRow
                  icon={MoonArt}
                  title="Dark mode"
                  description="Paused while we polish the new UI."
                  right={<AppSwitch accessibilityLabel="Dark mode" onChange={handleThemeToggle} value={false} />}
                />
              </Card>

              <PlainTitle tight title="Active sessions" trailing={<SessionCountPill />} />
              <SignedInDevices />

              {/* Report a problem (2026-11-28): straight to us, not to the property. */}
              <PlainTitle tight title="Help & support" />
              <Card style={COMPACT_CARD}>
                <SettingsRow
                  icon={BugArt}
                  title="Report a problem"
                  description="Tell us what went wrong. We read every report."
                  onPress={() => router.push("/report-problem")}
                />
              </Card>

              {/* The version as most apps show it: a quiet line at the foot, not a card (user, 2026-11-28). */}
              <View style={{ alignItems: "center", gap: 4, paddingBottom: spacing.md, paddingTop: spacing.lg }}>
                <AppMarkArt size={30} />
                <Text style={{ color: colors.inkSoft, fontFamily: fonts.sansBold, fontSize: 13 }}>Khatiyan</Text>
                <Text style={[type.caption, { color: colors.muted }]}>
                  Version {Constants.expoConfig?.version ?? "1.0.0"}
                </Text>
              </View>

            {opErrors.serverError ? <AlertModal message={opErrors.serverError} onClose={opErrors.dismissServerError} /> : null}
          </ScreenScrollView>

          <PinVerificationModal
            busy={pinFlowBusy}
            mode={pinModalMode}
            phone={phone}
            onClose={() => setPinModalMode(null)}
            onRequestOtp={async () => {
              await requestPinReset({ phone, channel: "SMS" }).unwrap();
            }}
            onVerifyOtp={async (otp) => {
              await verifyOtp({ phone, otp, purpose: "PIN_RESET" }).unwrap();
            }}
            onConfirm={async ({ currentPin, newPin, otp }) => {
              const activeMode = pinModalMode;
              const response =
                activeMode === "change"
                  ? await changePin({ currentPin, otp, newPin }).unwrap()
                  : await confirmPinReset({ phone, otp, newPin }).unwrap();
              await persistTokenSession(response);
              setPinModalMode(null);
              toast.success(activeMode === "change" ? "PIN changed successfully." : "PIN reset successfully.");
            }}
          />
        </>
      )}
    </BloomModalShell>
  );
}

/**
 * Identity at the top of settings: who you are, and the two things you can
 * change about it. Phone is deliberately read-only — changing it needs its own
 * OTP re-verification flow, which the backend does not expose.
 */
function ProfileCard({
  email,
  emailLoading,
  emailVerified,
  fullName,
  nameVerified,
  onClose,
  phone,
  photoUrl,
}: {
  email: string | null;
  emailLoading: boolean;
  emailVerified: boolean;
  fullName: string;
  /** The name came from a verified ID: a tick beside it, no word (user, 2026-11-28). */
  nameVerified: boolean;
  onClose: () => void;
  phone: string;
  photoUrl: string | null;
}) {
  const { colors, fonts, type } = useTheme();
  const initials = fullName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");

  return (
    // The brand navy, as the app icon's tile (user, 2026-11-27): the one card on
    // the screen about the person, so it is the one in colour. Fixed colours,
    // the same in light and dark.
    <Card style={{ backgroundColor: PROFILE_NAVY, borderColor: PROFILE_NAVY, overflow: "hidden" }}>
      <LinearGradient
        colors={[PROFILE_NAVY, "#24497F"]}
        end={{ x: 1, y: 1 }}
        start={{ x: 0, y: 0 }}
        style={{ bottom: 0, left: 0, position: "absolute", right: 0, top: 0 }}
      />
      {/* A soft disc of light behind the close, so the colour is not a flat slab. */}
      <View
        pointerEvents="none"
        style={{
          backgroundColor: "rgba(255, 255, 255, 0.06)",
          borderRadius: 999,
          height: 180,
          position: "absolute",
          right: -60,
          top: -70,
          width: 180,
        }}
      />

      {/* The close sits in the card's top-right, absolutely positioned so it
          does not push the avatar off centre. This card is the top of the screen
          now that the headers are gone, so it carries the way out. */}
      <AnimatedPressable
        accessibilityLabel="Close settings"
        accessibilityRole="button"
        hitSlop={10}
        onPress={onClose}
        style={{
          alignItems: "center",
          backgroundColor: "rgba(255, 255, 255, 0.16)",
          borderRadius: 999,
          height: 32,
          justifyContent: "center",
          position: "absolute",
          right: spacing.md,
          top: spacing.md,
          width: 32,
          zIndex: 1,
        }}
      >
        <X color="#FFFFFF" size={16} strokeWidth={2.4} />
      </AnimatedPressable>

      {/* A row, not a centred column: this card is a reminder of whose settings
          these are, not a portrait. A grey ring round the photo or the initials
          (user, 2026-11-27). */}
      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md, paddingRight: 40 }}>
        <View
          style={{
            alignItems: "center",
            borderColor: PROFILE_RING,
            borderRadius: 999,
            borderWidth: 2,
            height: 68,
            justifyContent: "center",
            width: 68,
          }}
        >
          {photoUrl ? (
            <Image source={{ uri: photoUrl }} style={{ borderRadius: 999, height: 58, width: 58 }} />
          ) : (
            <Text style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 22, letterSpacing: 0.5 }}>
              {initials || "?"}
            </Text>
          )}
        </View>

        {/* Read-only. The name, photo and email are edited on the profile screen. */}
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
            <FitText numberOfLines={1} style={{ color: "#FFFFFF", flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 20 }}>
              {cardName(fullName || "Add your name")}
            </FitText>
            {nameVerified ? (
              <BadgeCheck color={PROFILE_NAVY} fill="#4ADE80" size={20} strokeWidth={2.2} />
            ) : null}
          </View>
          {/* The app's own type, not mono, and the ten digits unbroken (user, 2026-11-08). */}
          <Text style={[type.description, { color: PROFILE_SOFT_TEXT, fontFamily: fonts.sansMedium }]}>
            {formatIndianPhone(phone).replace(/^(\+91) (\d{5}) (\d{5})$/, "$1 $2$3")}
          </Text>
        </View>
      </View>

      <Divider style={{ backgroundColor: "rgba(255, 255, 255, 0.16)" }} />

      <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
        <EnvelopeArt size={ROW_ART} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[type.caption, { color: PROFILE_SOFT_TEXT }]}>Email</Text>
          {emailLoading ? (
            <Skeleton height={14} width="58%" />
          ) : (
            <FitText numberOfLines={1} style={{ color: "#FFFFFF", fontFamily: fonts.sansBold, fontSize: 15 }}>
              {email ?? "Not added"}
            </FitText>
          )}
        </View>
        {email && emailVerified ? <VerifiedMark onDark /> : null}
      </View>
    </Card>
  );
}

/** The profile card's colours: the app icon's navy, a grey ring, and the soft text on it. */
const PROFILE_NAVY = "#14315F";
const PROFILE_RING = "#AEB9CC";
const PROFILE_SOFT_TEXT = "#C8D3E6";

function PinVerificationModal({
  busy,
  mode,
  onClose,
  onConfirm,
  onRequestOtp,
  onVerifyOtp,
  phone,
}: {
  busy: boolean;
  mode: PinModalMode | null;
  onClose: () => void;
  onConfirm: (payload: { currentPin: string; newPin: string; otp: string }) => Promise<void>;
  onRequestOtp: () => Promise<void>;
  onVerifyOtp: (otp: string) => Promise<void>;
  phone: string;
}) {
  // Refusals inside the PIN flow: wrong PIN, expired code.
  const pinErrors = useFormErrors<never>();

  const { colors, type } = useTheme();
  const toast = useToast();
  const [step, setStep] = useState<PinFlowStep>("details");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [otp, setOtp] = useState("");
  // Route this modal's status copy through the global toast; null clears no-op.
  const setMessage = useCallback(
    (value: string | null) => {
      if (value) {
        if (classifyToast(value) === "error") {
          pinErrors.failFromServer(value);
          return;
        }
        toast.show(value);
      }
    },
    [toast],
  );

  function resetAndClose() {
    setStep("details");
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    setOtp("");
    setMessage(null);
    onClose();
  }

  function validatePinPair() {
    if (!isValidCode(newPin)) {
      setMessage("New PIN must be exactly 6 digits.");
      return false;
    }
    if (newPin !== confirmPin) {
      setMessage("Both new PIN entries must match.");
      return false;
    }
    return true;
  }

  function validateDetails() {
    if (mode === "change" && !isValidCode(currentPin)) {
      setMessage("Enter your current 6 digit PIN.");
      return false;
    }

    if (!validatePinPair()) {
      return false;
    }

    if (mode === "change" && currentPin === newPin) {
      setMessage("New PIN must be different from current PIN.");
      return false;
    }
    return true;
  }

  async function handleRequestOtp() {
    setMessage(null);
    if (mode === "change" && !validateDetails()) {
      return;
    }

    try {
      await onRequestOtp();
      setStep("otp");
      setMessage("OTP sent for PIN verification.");
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function handleVerifyOtp() {
    setMessage(null);
    if (!isValidCode(otp)) {
      setMessage("Enter the 6 digit OTP.");
      return;
    }

    try {
      await onVerifyOtp(otp);
      setStep("pin");
      setMessage("OTP verified. Choose your new PIN.");
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  async function handleConfirm() {
    setMessage(null);
    if (!isValidCode(otp)) {
      setMessage("Enter the 6 digit OTP.");
      return;
    }
    if (mode === "forgot" && !validatePinPair()) {
      return;
    }

    try {
      await onConfirm({ currentPin, newPin, otp });
      resetFields();
    } catch (error) {
      setMessage(errorMessage(error));
    }
  }

  function resetFields() {
    setStep("details");
    setCurrentPin("");
    setNewPin("");
    setConfirmPin("");
    setOtp("");
    setMessage(null);
  }

  const visible = mode !== null;
  const title = mode === "change" ? "Change PIN" : "Forgot PIN";
  // The number is named inline rather than given its own labelled block: it is
  // one fact, and the block cost enough height to push the tallest step off a
  // static (non-scrolling) card once the keypad was up.
  // A new PIN ends every session the account holds, so that is said up front, in the same
  // lines as what to do, with the OTP straight after it (user, 2026-11-08).
  const subtitle = step === "otp"
    ? `Enter the OTP sent to ${formatIndianPhone(phone)}.`
    : step === "pin"
      ? "OTP verified. Choose and confirm a fresh PIN."
      : mode === "change"
        ? `Enter your current PIN and a new one. This signs you out everywhere. We will send an OTP to ${formatIndianPhone(phone)}.`
        : `Choose a fresh PIN after a quick check. This signs you out everywhere. We will send an OTP to ${formatIndianPhone(phone)}.`;

  if (!visible) return null;

  // A bottom-up sheet with the dark cross above it (user, 2026-11-08), sized to its content.
  return (
    <SheetShell
      onClose={resetAndClose}
      size="content"
      title={title}
    >
      {/* The description under the title's line (user, 2026-11-08). */}
      <Text style={[type.description, { color: colors.muted }]}>
        {subtitle}
      </Text>
      {/* Room above the first field: its label floats over the field's top edge (user, 2026-11-08). */}
      <View style={{ gap: spacing.md, paddingTop: spacing.xs }}>
      {step === "details" ? (
        <>
          {mode === "change" ? (
            <>
              <CodeField label="Current PIN" secureTextEntry value={currentPin} onChangeText={setCurrentPin} />
              <CodeField label="New PIN" secureTextEntry value={newPin} onChangeText={setNewPin} />
              <CodeField label="Retype PIN" secureTextEntry value={confirmPin} onChangeText={setConfirmPin} />
            </>
          ) : null}
          <PrimaryButton busy={busy} label="Send OTP" onPress={() => void handleRequestOtp()} />
        </>
      ) : step === "otp" ? (
        <>
          <CodeField label="OTP" value={otp} onChangeText={setOtp} />
          <PrimaryButton
            busy={busy}
            label={mode === "change" ? "Change PIN" : "Verify OTP"}
            onPress={() => void (mode === "change" ? handleConfirm() : handleVerifyOtp())}
          />
          <SecondaryButton busy={busy} label="Resend OTP" onPress={() => void handleRequestOtp()} />
        </>
      ) : (
        <>
          <CodeField label="New PIN" secureTextEntry value={newPin} onChangeText={setNewPin} />
          <CodeField label="Retype PIN" secureTextEntry value={confirmPin} onChangeText={setConfirmPin} />
          <PrimaryButton busy={busy} label="Reset PIN" onPress={() => void handleConfirm()} />
        </>
      )}
      </View>
    </SheetShell>
  );
}

/**
 * A section's title as plain text, not a heading band (user, 2026-11-08), the Account tab's
 * Registered properties look. `tight` pulls the section under it up to the title, out of the
 * screen's larger gap.
 */
function PlainTitle({ tight = false, title, trailing }: { tight?: boolean; title: string; trailing?: ReactNode }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ marginBottom: tight ? spacing.sm - spacing.lg : 0 }}>
      <SectionHeading title={title} trailing={trailing} />
    </View>
  );
}

/** Every settings row's icon size: the colour art reads at 36, not at a glyph's 19. */
const ROW_ART = 30;

/** The settings cards, a little tighter than the default (user, 2026-11-28). */
const COMPACT_CARD = { gap: spacing.sm + 2, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 4 } as const;

/** A hairline between rows that starts under the text, not under the icon. */
function RowDivider() {
  return <Divider style={{ marginLeft: ROW_ART + spacing.md }} />;
}

function SettingsRow({
  description,
  icon: Icon,
  onPress,
  title,
}: {
  description: string;
  icon: ComponentType<LucideProps>;
  onPress: () => void;
  title: string;
}) {
  const { colors, fonts, type } = useTheme();

  return (
    // Rows of one decision ("the PIN") share a card, split by an inset hairline.
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}
    >
      <Icon size={ROW_ART} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>
          {title}
        </Text>
        <Text style={[type.description, { color: colors.muted }]}>
          {description}
        </Text>
      </View>
      {/* The row opens something, the preference rows beside it do not. */}
      <ChevronRight color={colors.muted} size={18} strokeWidth={2.2} />
    </AnimatedPressable>
  );
}

function PreferenceRow({
  description,
  icon: Icon,
  right,
  title,
}: {
  description: string;
  icon: ComponentType<LucideProps>;
  right: ReactNode;
  title: string;
}) {
  const { colors, fonts, type } = useTheme();

  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.md }}>
      <Icon size={ROW_ART} />
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 15 }}>
          {title}
        </Text>
        <Text style={[type.description, { color: colors.muted }]}>
          {description}
        </Text>
      </View>
      {right}
    </View>
  );
}

function PrimaryButton({ busy, label, onPress }: { busy?: boolean; label: string; onPress: () => void }) {
  const { colors, fonts } = useTheme();

  return (
    <AnimatedPressable
      onPress={busy ? undefined : onPress}
      style={{
        alignItems: "center",
        backgroundColor: colors.primary,
        borderRadius: 12,
        justifyContent: "center",
        minHeight: 52,
        padding: spacing.md,
      }}
    >
      {busy ? (
        <ActivityIndicator color={colors.onPrimary} />
      ) : (
        <Text
          style={{
            color: colors.onPrimary,
            fontFamily: fonts.sansBold,
            fontSize: 14,
            letterSpacing: 0.4,
          }}
        >
          {label}
        </Text>
      )}
    </AnimatedPressable>
  );
}

function SecondaryButton({ busy, label, onPress }: { busy?: boolean; label: string; onPress: () => void }) {
  const { colors, fonts } = useTheme();

  return (
    <AnimatedPressable
      onPress={busy ? undefined : onPress}
      style={{
        alignItems: "center",
        backgroundColor: "transparent",
        // White buttons are blue-bordered, app wide (user, 2026-10-17).
        borderColor: colors.primary,
        borderRadius: 12,
        borderWidth: 1,
        justifyContent: "center",
        minHeight: 48,
        padding: spacing.md,
      }}
    >
      <Text
        style={{
          color: colors.primary,
          fontFamily: fonts.sansBold,
          fontSize: 13,
          letterSpacing: 0.4,
        }}
      >
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function CloseButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <AnimatedPressable
      accessibilityLabel="Close settings"
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderRadius: 10,
        borderWidth: 1,
        height: 36,
        justifyContent: "center",
        width: 36,
      }}
    >
      <X color={colors.ink} size={18} strokeWidth={2.2} />
    </AnimatedPressable>
  );
}

function errorMessage(error: unknown) {
  if (typeof error === "object" && error && "data" in error) {
    const data = (error as { data?: { message?: string } }).data;
    if (data?.message) {
      return data.message;
    }
  }

  if (typeof error === "object" && error && "status" in error) {
    const queryError = error as { status?: unknown; error?: unknown; data?: unknown };
    if (queryError.status === "FETCH_ERROR") {
      return "Could not connect. Check your connection and try again.";
    }
    if (typeof queryError.status === "number") {
      if (typeof queryError.data === "object" && queryError.data && "message" in queryError.data) {
        const message = (queryError.data as { message?: unknown }).message;
        if (typeof message === "string") {
          return message;
        }
      }
      return `Request failed with HTTP ${queryError.status}.`;
    }
    if (typeof queryError.error === "string") {
      return queryError.error;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Something went wrong. Please try again.";
}

function isValidCode(value: string) {
  return /^\d{6}$/.test(value);
}

/**
 * The particulars an agreement names you by.
 *
 * <p>Permanent address, date of birth and gender. None of them gate profile
 * completion — that stays name, phone and email — because a tenant with no
 * agreement never needs any of them, and blocking a profile on fields most
 * people will not use would be a wall in front of everyone to serve a few.
 *
 * <p>The address IS required to onboard a tenant, but the demand belongs at
 * onboarding, where it can say why. A settings screen refusing to save until you
 * supply an address cannot explain what it is for.
 *
 * <p>Age and gender are optional even there. The deed omits them when absent
 * rather than printing a blank, so nobody has to answer a question they would
 * rather not to let a tenancy start.
 */
/** What the identity details are for, to an owner (user, 2026-11-08). */
const OWNER_IDENTITY_STEPS: HowItWorksStep[] = [
  { title: "On your tenancy agreements", body: "Each agreement names you as the landlord with these details." },
  { title: "Address before onboarding", body: "Add your permanent address before you onboard a tenant." },
  { title: "Age and gender are optional", body: "They are left off the agreement when blank." },
  { title: "Locked once verified", body: "A verified ID fixes your date of birth and gender." },
];

/** The same, to a tenant: their agreement and their verification, never onboarding. */
const TENANT_IDENTITY_STEPS: HowItWorksStep[] = [
  { title: "On your tenancy agreement", body: "Your agreement names you with these details." },
  { title: "Used for verification", body: "Verifying your ID checks your date of birth and gender against it." },
  { title: "Locked once verified", body: "After verification, your date of birth and gender cannot be changed here." },
  { title: "Age and gender are optional", body: "They are left off your agreement when blank." },
];

/** Beside a field whose value comes from a verified ID, locked or not yet (2026-11-28). */
/** At the right end of the field's label row (user, 2026-11-27). */
function VerifiedFlag() {
  return <VerifiedMark style={{ marginLeft: "auto" }} />;
}

/**
 * "Verified" as a filled tick badge and bold green words, no chip behind them
 * (user, 2026-11-27). `onDark` for the navy profile card, where the app's
 * green is too dark to read.
 */
function VerifiedMark({ onDark = false, style }: { onDark?: boolean; style?: ViewStyle }) {
  const { colors, fonts } = useTheme();
  const green = onDark ? "#4ADE80" : colors.jade;
  return (
    <View style={[{ alignItems: "center", flexDirection: "row", gap: 2 }, style]}>
      <BadgeCheck color={onDark ? PROFILE_NAVY : "#FFFFFF"} fill={green} size={17} strokeWidth={2.2} />
      <Text style={{ color: green, fontFamily: fonts.sansBold, fontSize: 13.5 }}>Verified</Text>
    </View>
  );
}

function IdentityCard() {
  const { colors, type } = useTheme();
  const toast = useToast();
  const identityQuery = useGetMyIdentityQuery();
  const [saveIdentity, saveState] = useUpdateMyIdentityMutation();
  const form = useFormErrors<"pincode">();

  const [address, setAddress] = useState("");
  const [pincode, setPincode] = useState("");
  const [dob, setDob] = useState("");
  const [gender, setGender] = useState<Gender | null>(null);

  // Seeded once the server copy lands. Keyed on the record's id so a cache
  // refresh does not wipe an edit in progress.
  useEffect(() => {
    const held = identityQuery.data;
    if (!held) {
      return;
    }
    setAddress(held.permanentAddress ?? "");
    setPincode(held.permanentAddressPincode ?? "");
    setDob(held.dateOfBirth ?? "");
    setGender(held.gender);
    seededIdentity.current = held;
  }, [identityQuery.data?.id]);
  // A pull-to-refresh reloads these from the fresh copy when they have no edits (2026-11-07).
  const seededIdentity = useRef<typeof identityQuery.data>(undefined);
  usePullRefreshed(() => {
    const fresh = identityQuery.data;
    const base = seededIdentity.current;
    if (!fresh || !base) return;
    const untouched = address === (base.permanentAddress ?? "") && pincode === (base.permanentAddressPincode ?? "")
      && dob === (base.dateOfBirth ?? "") && gender === base.gender;
    if (!untouched) return;
    setAddress(fresh.permanentAddress ?? "");
    setPincode(fresh.permanentAddressPincode ?? "");
    setDob(fresh.dateOfBirth ?? "");
    setGender(fresh.gender);
    seededIdentity.current = fresh;
  });

  /**
   * Whether anything actually differs from the stored copy.
   *
   * <p>The button was always live, so the only answer to "did that save" was
   * pressing it again and getting the same toast. Comparing against the server
   * copy rather than tracking edits means typing a character and deleting it
   * leaves the button off, which is the honest answer.
   *
   * <p>Trimmed on both sides because the save trims before sending — trailing
   * whitespace is not a change anyone made.
   */
  const held = identityQuery.data;
  // Locked by a verified ID: shown, not editable. The server refuses a change
  // too, rather than quietly dropping it as it once did. Only the date of birth
  // and gender: the address is not part of verification (2026-09-27).
  // Since 2026-11-28 they lock at signing the agreement, not at verification.
  const locked = held?.detailsLocked === true;
  // During a tenancy the gender is fixed whatever its source (user, 2026-11-28).
  const genderLocked = held?.detailsLocked === true;
  // A change that would remove the Verified tenant badge, waiting for a yes (2026-11-28).
  const [confirmBadgeLoss, setConfirmBadgeLoss] = useState(false);
  const isDirty =
    address.trim() !== (held?.permanentAddress ?? "") ||
    pincode.trim() !== (held?.permanentAddressPincode ?? "") ||
    dob.trim() !== (held?.dateOfBirth ?? "") ||
    gender !== (held?.gender ?? null);

  const save = async (confirmed = false) => {
    // A PIN code is either six digits or absent. Half of one is neither, and it
    // is the only field here the server will refuse.
    if (!form.validate(pincode.trim() && !/^\d{6}$/.test(pincode.trim())
      ? { pincode: "A PIN code is 6 digits." }
      : {})) {
      return;
    }

    if (!confirmed && badgeAtRisk(held, { dateOfBirth: dob.trim() ? dob.trim() : null, gender })) {
      setConfirmBadgeLoss(true);
      return;
    }

    try {
      await saveIdentity({
        dateOfBirth: dob.trim() ? dob.trim() : null,
        gender,
        permanentAddress: address.trim() ? address.trim() : null,
        permanentAddressPincode: pincode.trim() ? pincode.trim() : null,
      }).unwrap();
      toast.success("Details saved");
    } catch (caught) {
      form.failFromServer(errorMessage(caught));
    }
  };

  return (
    <Card>
      {confirmBadgeLoss ? (
        <ConfirmDialog
          confirmLabel="Save"
          destructive
          message={BADGE_EDIT_WARNING}
          onCancel={() => setConfirmBadgeLoss(false)}
          onConfirm={() => {
            setConfirmBadgeLoss(false);
            void save(true);
          }}
          title="Remove your badge?"
        />
      ) : null}
      {/* The icon rides on each field's LABEL rather than in a column beside
          it. Wrapped in a row, every input started where its icon ended, so the
          boxes sat indented from the paragraph above and from each other's
          labels. On the label line they mark the field and the inputs keep one
          left margin. */}
      {identityQuery.isLoading && !identityQuery.data ? (
        <AccountIdentityFieldsSkeleton />
      ) : (
        <>
          <FormInput
            icon={AddressLabelArt}
            label="Permanent address"
            multiline
            onChangeText={setAddress}
            placeholder=""
            value={address}
          />
          <FormInput
            error={form.errors.pincode}
            icon={PostcodeLabelArt}
            keyboardType="number-pad"
            label="PIN code"
            maxLength={6}
            onChangeText={(text) => {
              setPincode(text.replace(/[^0-9]/g, ""));
              form.clearField("pincode");
            }}
            placeholder=""
            value={pincode}
          />
          {/* No "(optional)" suffix. The paragraph above already says which fields
              are optional, and repeating it on every label makes the required ones
              look like an oversight rather than a rule. */}
          <DateOfBirthField
            disabled={locked}
            icon={BirthdayLabelArt}
            // Verified shows once verified, before the lock at signing (user, 2026-11-28).
            labelAccessory={held?.identityVerified ? <VerifiedFlag /> : undefined}
            onChange={setDob}
            value={dob}
          />

          <GenderPicker
            disabled={genderLocked}
            icon={GenderLabelArt}
            labelAccessory={held?.genderVerified ? <VerifiedFlag /> : undefined}
            onChange={setGender}
            value={gender}
          />
        </>
      )}

      {/* Always there: the address is never verified, so it stays editable. */}
      <ActionButton
        disabled={saveState.isLoading || form.blocked || !isDirty}
        label="Save details"
        onPress={() => void save()}
      />

      {form.serverError ? (
        <AlertModal message={form.serverError} onClose={form.dismissServerError} />
      ) : null}
    </Card>
  );
}
