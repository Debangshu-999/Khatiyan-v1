import { RingSpinner } from "@/components/ring-spinner";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { SectionHeading } from "@/components/section-heading";
import { Image, Text, View, type ViewStyle } from "react-native";
import { loadFailure, LoadFailedScreen } from "@/components/load-failed";
import { PropertyIcon } from "@/components/property-icon";
import { TwoBuildingsIcon } from "@/components/two-buildings-icon";
import { ColorCalendarIcon } from "@/components/color-calendar-icon";
import { GenderPairIcon } from "@/components/gender-pair-icon";
import { ProfileStateIcon } from "@/components/profile-state-icon";
import { AppTextInput } from "@/components/app-text-input";
import { emailProblem } from "@/features/forms/email-validation";
import { GENDER_LABELS } from "@/features/account/gender-picker";
import * as ImagePicker from "expo-image-picker";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import {
  Camera,
  Check,
  ChevronRight,
  Home,
  MailCheck,
  Image as ImageIcon,
  Pencil,
  Plus,
  Power,
  ShieldCheck,
  BadgeCheck,
  type LucideProps } from "lucide-react-native";
import { VerifiedTenantModal } from "@/features/account/verified-tenant-modal";
import { useGetVerifiedTenantQuery } from "@/store/services/verification-api";
import { useGetMyActiveTenancyQuery } from "@/store/services/tenancy-api";
import { BADGE_EDIT_WARNING, badgeAtRisk } from "@/features/account/verified-tenant-edits";
import { errorMessage } from "@/features/forms/server-error";
import { DeleteIcon as Trash2 } from "@/components/delete-icon";
import Ionicons from "@expo/vector-icons/Ionicons";

import { clearStoredSession, saveSession } from "@/auth/session-storage";
import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { Divider } from "@/components/divider";
import { Skeleton } from "@/components/skeletons";
import { OwnerInsetListSkeleton } from "@/components/skeletons/owner";
import { Lightbox } from "@/components/image-carousel";
import { SheetShell } from "@/components/sheet-shell";
import { AlertModal } from "@/components/alert-modal";
import { FieldError } from "@/components/field-error";
import { useFormErrors } from "@/features/forms/use-form-errors";
import { useToast } from "@/components/toast";
import { GradientText } from "@/components/gradient-text";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { loadPinnedOwnerModulesForUser, saveActiveAccount } from "@/config/app-settings-storage";
import { accountDescription, accountLabel, useAvailableAccounts, type AccountType } from "@/features/account/accounts";
import { EnquiryReplySettings } from "@/features/account/enquiry-reply-settings";
import { AadhaarVerificationSection } from "@/features/account/aadhaar-verification-section";
import { EnvelopeArt, HandsetArt, IdCardArt, MapPinArt } from "@/features/account/settings-art";
import { ProfileEditModal, type ProfileEditField } from "@/features/account/profile-edit-modal";
import { ActionButton, ConfirmDialog } from "@/features/owner/owner-ui";
import { LogoutDialog } from "@/features/auth/logout-dialog";
import { uploadAsset } from "@/features/uploads/upload-asset";
import { api } from "@/store/api";
import { useAppDispatch, useAppSelector } from "@/store/hooks";
import { currentDevicePushToken } from "@/features/notifications/device-registration";
import { useReleaseDeviceMutation } from "@/store/services/notification-api";
import { useGetEmailRecoveryStatusQuery, useGetMyIdentityQuery, useGetProfileQuery, useRequestEmailVerificationMutation, useSignOutCurrentSessionMutation, useUpdateProfileMutation, useUpdateRecoveryEmailMutation, type UserIdentity } from "@/store/services/auth-api";
import { MAX_OWNER_PROPERTIES, useListMyPropertiesQuery } from "@/store/services/property-api";
import { clearActiveAccount, setActiveAccount } from "@/store/slices/account-slice";
import { clearSession, setSession } from "@/store/slices/auth-slice";
import { setPinnedOwnerModules } from "@/store/slices/owner-pins-slice";
import { cardShadow, softShadow } from "@/theme/shadows";
import { radii, spacing } from "@/theme/spacing";
import { BookingsIcon, EnquiriesIcon, PropertyVisitsIcon } from "@/features/property/property-control-icons";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";
import { cardName } from "@/lib/person-name";

/** The pencil beside the profile name, and the spacer that balances it. */
const NAME_EDIT_SLOT = 15;
/** How long sign-out waits for the server before signing out locally anyway. */
const SIGN_OUT_TIMEOUT_MS = 3000;

export default function AccountScreen() {
  const router = useGuardedRouter();
  const dispatch = useAppDispatch();
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  // "email" is the one field on this screen; everything else here is a photo or
  // permission failure with nothing on screen to correct, so it goes to the modal.
  const form = useFormErrors<"email">();
  const auth = useAppSelector((state) => state.auth);
  const activeAccount = useAppSelector((state) => state.account.activeAccount);
  const profileQuery = useGetProfileQuery();
  const emailRecoveryQuery = useGetEmailRecoveryStatusQuery(undefined, { skip: !auth.accessToken });
  const identityQuery = useGetMyIdentityQuery(undefined, { skip: !auth.accessToken });
  const identity = identityQuery.data;
  // The Verified tenant badge (user, 2026-11-28). The name locks with the date of
  // birth and gender from signing to the end of the tenancy.
  const verifiedTenant = identity?.verifiedTenant ?? null;
  const nameLocked = identity?.detailsLocked === true;
  const badgeQuery = useGetVerifiedTenantQuery();
  const [badgeOpen, setBadgeOpen] = useState(false);
  // A new name that would remove the badge, waiting for the person to confirm it.
  const [pendingName, setPendingName] = useState<string | null>(null);
  const identityLoading = identityQuery.isLoading && !identity;
  const profileCompletion = describeProfileCompletion(identity);
  const [updateRecoveryEmail, updateRecoveryEmailState] = useUpdateRecoveryEmailMutation();
  const [requestEmailVerification, requestEmailVerificationState] = useRequestEmailVerificationMutation();
  const [updateProfile, updateProfileState] = useUpdateProfileMutation();
  const [signOutCurrentSession] = useSignOutCurrentSessionMutation();
  const [releaseDevice] = useReleaseDeviceMutation();
  const user = profileQuery.data ?? auth.user;
  const { accounts, loading: accountsLoading } = useAvailableAccounts();
  const ownerPropertiesQuery = useListMyPropertiesQuery(undefined, { skip: !accounts.includes("owner") });
  const ownerPropertyCount = ownerPropertiesQuery.data?.length ?? 0;
  // The server refuses past this too — the button is the courtesy, not the gate.
  const atPropertyCap = ownerPropertyCount >= MAX_OWNER_PROPERTIES;
  /**
   * Whether this session is the owner side.
   *
   * <p>Falls back to the account's own role while the active account is still
   * being resolved, so a setting does not flash in and out on load.
   */
  const isOwnerAccount = activeAccount === "owner" || (!activeAccount && user?.role === "OWNER");
  // A tenant whose agreement waits for signing verifies inside it, so the
  // Account tab's check stays hidden until they are onboarded (user, 2026-11-29).
  const myTenancyQuery = useGetMyActiveTenancyQuery(undefined, { skip: isOwnerAccount });
  const agreementPending = myTenancyQuery.data?.tenancy.status === "PENDING_ACCEPTANCE";

  const accessLabel = activeAccount
    ? accountLabel(activeAccount)
    : accountsLoading
      ? "Checking"
      : accessLabelFor(user?.role, Boolean(user?.activeTenant), accounts.includes("manager"));

  async function switchAccount(account: AccountType) {
    dispatch(setActiveAccount(account));
    await saveActiveAccount(account);
    if (user?.id) {
      const pins = await loadPinnedOwnerModulesForUser(user.id);
      dispatch(setPinnedOwnerModules(pins));
    } else {
      dispatch(setPinnedOwnerModules([]));
    }
  }

  async function handleLogout() {
    // End the session on the server first, while there is still a token to
    // send. Without this the session stayed live until the token expired and
    // counted against the device cap, so a few sign-in/sign-out cycles on one
    // phone were refused as "too many devices". Best effort and time-boxed: a
    // sign-out must never hang or fail because the network did.
    // This phone stops receiving this person's pushes first, while the session
    // can still say whose token it is. Otherwise the next person to sign in on
    // the phone would see the last one's notifications until they turned push on.
    await Promise.race([
      (async () => {
        const pushToken = await currentDevicePushToken();
        if (pushToken) {
          await releaseDevice({ provider: "FIREBASE", providerToken: pushToken }).unwrap().catch(() => undefined);
        }
        await signOutCurrentSession().unwrap().catch(() => undefined);
      })(),
      new Promise((resolve) => setTimeout(resolve, SIGN_OUT_TIMEOUT_MS)),
    ]);
    dispatch(clearActiveAccount());
    dispatch(setPinnedOwnerModules([]));
    void saveActiveAccount(null);
    dispatch(clearSession());
    dispatch(api.util.resetApiState());
    await clearStoredSession();
    router.replace("/auth");
  }

  const displayName = user?.fullName?.trim() || "Khatiyan user";
  const [pickedImageUri, setPickedImageUri] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [confirmRemovePhoto, setConfirmRemovePhoto] = useState(false);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [emailDraft, setEmailDraft] = useState("");
  const [profileEdit, setProfileEdit] = useState<ProfileEditField | null>(null);
  const [completionInfoOpen, setCompletionInfoOpen] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  useEffect(() => {
    if (profileCompletion.complete) setCompletionInfoOpen(false);
  }, [profileCompletion.complete]);
  const profileImageUri = pickedImageUri ?? profileQuery.data?.profilePhotoUrl ?? null;

  async function saveRecoveryEmail() {
    const email = emailDraft.trim();
    const emailIssue = emailProblem(email, "Enter an email address.");
    if (!form.validate(emailIssue ? { email: emailIssue } : {})) {
      return;
    }
    try {
      await updateRecoveryEmail({ email }).unwrap();
      setEmailDraft("");
      toast.success("Email added. Verify it before using email sign-in or PIN reset.");
    } catch (error) {
      form.failFromServer(error instanceof Error ? error.message : "Unable to add recovery email.");
    }
  }

  /** Saves the name and keeps the cached session in step, so it changes everywhere at once. */
  async function saveName(nextValue: string) {
    const updated = await updateProfile({ fullName: nextValue }).unwrap();
    if (auth.accessToken) {
      const session = { accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: updated };
      dispatch(setSession(session));
      await saveSession(session);
    }
    setProfileEdit(null);
    toast.success("Name updated.");
  }

  async function sendVerificationLink() {
    // The server would reject this anyway, but a toast that names the problem
    // beats a generic failure — and the link is only reachable when an address
    // is on file, so this catches the race where it was just removed.
    if (!emailRecoveryQuery.data?.email?.trim()) {
      form.failFromServer("Add an email address first.");
      return;
    }
    if (requestEmailVerificationState.isLoading) {
      return;
    }
    try {
      await requestEmailVerification().unwrap();
      toast.success("Verification link sent to your email.");
    } catch (error) {
      form.failFromServer(error instanceof Error ? error.message : "Unable to send verification link.");
    }
  }
  /**
   * The name that rides along with any photo save.
   *
   * <p>`displayName` falls back to "Khatiyan user" so the header is never
   * blank; sending that to the API would rename someone as a side effect of
   * touching their photo, so the real value is used and its absence is an
   * error rather than a default.
   */
  function nameForPhotoSave() {
    return user?.fullName?.trim() ?? "";
  }

  /** Persists a photo change and keeps the cached session in step. */
  async function savePhoto(url: string, publicId: string | null) {
    const updated = await updateProfile({
      fullName: nameForPhotoSave(),
      profilePhotoPublicId: publicId,
      profilePhotoUrl: url,
    }).unwrap();

    // The avatar is read from the session on other screens, so this is what
    // makes the change show up everywhere rather than only after a sign-in.
    if (auth.accessToken) {
      const session = { accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: updated };
      dispatch(setSession(session));
      await saveSession(session);
    }
  }

  /**
   * Uploads a picked photo and saves it.
   *
   * <p>This used to end at {@code setPickedImageUri}: the photo was held in
   * component state and never uploaded or saved, so it survived until the next
   * navigation and existed on no other device. The picture appeared to change,
   * which is worse than the button doing nothing.
   */
  async function attachPhoto(asset: ImagePicker.ImagePickerAsset) {
    if (!nameForPhotoSave()) {
      form.failFromServer("Add your name before setting a photo.");
      return;
    }

    // Shown straight from the device file while the upload runs — otherwise the
    // avatar sits unchanged and the tap reads as having failed.
    setPickedImageUri(asset.uri);
    setUploadingPhoto(true);
    try {
      const uploaded = await uploadAsset(
        {
          mimeType: asset.mimeType,
          name: asset.fileName ?? "Profile photo",
          size: asset.fileSize,
          uri: asset.uri,
        },
        "PROFILE_PHOTO",
      );
      await savePhoto(uploaded.url, uploaded.publicId);
      // Drop the local preview so the stored URL is what renders from here on.
      setPickedImageUri(null);
      toast.success("Profile photo updated.");
    } catch (error) {
      setPickedImageUri(null);
      form.failFromServer(
        error instanceof Error && error.message ? error.message : "Could not update your photo. Try again.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  async function pickProfileImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      form.failFromServer("Allow photo library access to change your picture.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      await attachPhoto(result.assets[0]);
    }
  }

  async function captureProfileImage() {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      form.failFromServer("Allow camera access to take a picture.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      mediaTypes: ["images"],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      await attachPhoto(result.assets[0]);
    }
  }

  /**
   * Clears the photo.
   *
   * <p>Blank, not null: the server reads null as "leave it alone" and blank as
   * "remove it", so null here would silently do nothing.
   */
  async function removeProfileImage() {
    if (!nameForPhotoSave()) {
      form.failFromServer("Add your name before changing your photo.");
      return;
    }
    setUploadingPhoto(true);
    try {
      await savePhoto("", "");
      setPickedImageUri(null);
      toast.success("Profile photo removed.");
    } catch (error) {
      form.failFromServer(
        error instanceof Error && error.message ? error.message : "Could not remove your photo. Try again.",
      );
    } finally {
      setUploadingPhoto(false);
    }
  }

  const loadFailed = loadFailure(profileQuery);
  if (loadFailed) {
    return <LoadFailedScreen failure={loadFailed} />;
  }

  return (
    <ScreenScrollView
      safeAreaEdges={["top", "bottom"]}
      // The default in-tabs padding is 96, sized to clear the tab bar without a
      // safe-area edge. This screen has one, so the inset was being counted
      // twice and left a hand's width of nothing under the log out button. The
      // bar is 60 tall and the SafeAreaView already supplies the rest.
      contentContainerStyle={{ paddingBottom: 60 + spacing.md }}
    >
      <ScreenHeader
        // "Your profile." for everyone (user, 2026-11-15): the tenant profile is the owner's view of a stay.
        title="Your"
        italicTail="profile."
        subtitle="Your identity, account access and saved details."
        trailing={<HeaderIconButton icon={SettingsGlyph} label="Open settings" onPress={() => router.push("/account-settings")} />}
      />

      <View style={{ alignItems: "center", gap: spacing.md }}>
        <ProfileAvatar
          busy={uploadingPhoto}
          imageUri={profileImageUri}
          name={displayName}
          onEdit={() => setPhotoSheetOpen(true)}
          onView={() => setPhotoViewerOpen(true)}
        />
        <View style={{ alignItems: "center", gap: spacing.xxs }}>
          {/* The pencil sits beside the name rather than in a settings screen,
              because this is where the name is read. */}
          {/* The NAME is centred, not the name-plus-pencil. A row that simply
              centres both puts the name off-centre by half the icon's width, so
              an empty slot the same size balances it on the left. The pencil then
              sits after the name without being part of what is centred. */}
          <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.xs, justifyContent: "center" }}>
            <View style={{ width: NAME_EDIT_SLOT }} />
            <FitText
              numberOfLines={1}
              style={{
                color: colors.ink,
                fontFamily: fonts.sansBold,
                fontSize: 20,
                textAlign: "center",
              }}
            >
              {cardName(displayName)}
            </FitText>
            {/* The green badge, as in Account settings, never blue (user, 2026-11-28). */}
            {verifiedTenant ? (
              <AnimatedPressable
                accessibilityLabel="Verified tenant badge"
                accessibilityRole="button"
                hitSlop={8}
                onPress={() => setBadgeOpen(true)}
              >
                <BadgeCheck color="#FFFFFF" fill="#4ADE80" size={20} strokeWidth={2.2} />
              </AnimatedPressable>
            ) : null}
            {/* No pencil while the name is locked by a tenancy. */}
            {nameLocked ? null : (
              <AnimatedPressable
                accessibilityLabel="Edit name"
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => setProfileEdit("name")}
                style={{ width: NAME_EDIT_SLOT }}
              >
                <Pencil color={colors.kicker} size={NAME_EDIT_SLOT} strokeWidth={2.2} />
              </AnimatedPressable>
            )}
          </View>
          {/* The role in bold, for owners and tenants alike (user, 2026-11-15). */}
          {/* Dark green for a verified tenant (user, 2026-11-28). */}
          <Text style={[type.caption, { color: verifiedTenant && nameLocked ? colors.jadeDeep : colors.muted, fontFamily: fonts.sansBold, textAlign: "center" }]}>
            {verifiedTenant && nameLocked ? "Verified tenant" : accessLabel}
          </Text>
        </View>
        {/* Their tenant profile, as the property sees it, while they have a stay (user, 2026-11-15). */}
        {user?.activeTenant ? (
          <AnimatedPressable
            accessibilityHint="Opens your stay as your property sees it"
            accessibilityLabel="View tenant profile"
            accessibilityRole="button"
            onPress={() => router.push("/tenant-profile")}
            style={{
              alignItems: "center",
              alignSelf: "center",
              // No border (user, 2026-11-15), and pulled up close to the role line.
              flexDirection: "row",
              gap: 2,
              marginTop: -spacing.sm,
              minHeight: 32,
              paddingHorizontal: spacing.sm,
            }}
          >
            {/* As wide as the arrow, so the words sit dead centre under the role. */}
            <View style={{ width: 16 }} />
            {/* Blue into violet, the View more button's colours (user, 2026-11-15). */}
            <GradientText colors={["#3D6BEA", "#5A5CE6", "#7A52DC"]} fontFamily={fonts.sansBold} fontSize={13.5}>View tenant profile</GradientText>
            <ChevronRight color="#7A52DC" size={16} strokeWidth={2.4} />
          </AnimatedPressable>
        ) : null}
      </View>

      {/* No subheadings on this screen, and no lines between its sections (user, 2026-11-08). */}
      <View style={{ gap: spacing.sm }}>
        {/* The four facts as tiles, the Home wallet tile's look (user, 2026-11-08). */}
        <View style={{ alignItems: "stretch", flexDirection: "row", gap: spacing.sm }}>
          {/* Coloured marks (user, 2026-11-08): the status shield in its state colour,
              a filled person in the profile's, both gender symbols, the month picker's calendar. */}
          <AccountTile
            art={<ShieldCheck color="#FFFFFF" fill={user?.active ? colors.jade : colors.danger} size={30} strokeWidth={2.1} />}
            label="Account status"
            value={user?.active ? "Active" : "Inactive"}
            valueColor={user?.active ? colors.jade : colors.danger}
          />
          <AccountTile
            accessibilityLabel={profileCompletion.complete ? "Profile" : "View profile completion"}
            art={<ProfileStateIcon color={profileCompletion.complete ? colors.jade : colors.warning} complete={profileCompletion.complete} />}
            label="Profile"
            loading={identityLoading}
            onPress={!identityLoading && !profileCompletion.complete ? () => setCompletionInfoOpen(true) : undefined}
            value={profileCompletion.complete ? "Complete" : "Incomplete"}
            valueColor={profileCompletion.complete ? colors.jade : colors.warningText}
          />
        </View>
        <View style={{ alignItems: "stretch", flexDirection: "row", gap: spacing.sm }}>
          <AccountTile
            accessibilityLabel="Edit gender in account settings"
            art={<GenderPairIcon size={28} />}
            label="Gender"
            loading={identityLoading}
            onPress={() => router.push("/account-settings")}
            value={identity?.gender ? GENDER_LABELS[identity.gender] : "Not set"}
          />
          <AccountTile
            accessibilityLabel="Edit date of birth in account settings"
            art={<ColorCalendarIcon size={28} />}
            label="Date of birth"
            loading={identityLoading}
            onPress={() => router.push("/account-settings")}
            value={identity?.dateOfBirth ? formatBirthDate(identity.dateOfBirth) : "Not set"}
          />
        </View>

        {/* Phone, email, address and reference in one card, a line between each (user, 2026-11-08). */}
        <View style={infoGroupStyle(colors)}>
        <PersonalInfoCard flat icon={HandsetArt}>
          <ReadonlyField
            hideStatusDivider
            label="Registered phone"
            prefix={<DialCodePrefix />}
            status={user?.phoneVerified ? "Verified" : "Not verified"}
            value={formatPhone(user?.phone)}
          />
        </PersonalInfoCard>
        <Divider />

        <PersonalInfoCard flat icon={EnvelopeArt}>
            {/* Before either branch. "No email yet" and "still asking" are not
                the same thing, and the form is what the app shows for the
                first — so every load flashed "Add your email" and an Add email
                button at people who already have one. */}
            {emailRecoveryQuery.isLoading ? (
              <View style={{ gap: spacing.xs }}>
                <Text style={[type.caption, { color: colors.muted }]}>Email</Text>
                <Skeleton height={20} width="62%" />
              </View>
            ) : emailRecoveryQuery.data?.email ? (
              <ReadonlyField
                label="Email"
                onEdit={() => setProfileEdit("email")}
                onStatusPress={emailRecoveryQuery.data.verified ? undefined : () => void sendVerificationLink()}
                status={
                  emailRecoveryQuery.data.verified
                    ? "Verified"
                    : requestEmailVerificationState.isLoading
                      ? "Sending…"
                      : "Verify"
                }
                value={emailRecoveryQuery.data.email}
              />
            ) : (
              <View style={{ gap: spacing.xs }}>
                <Text style={[type.caption, { color: colors.muted }]}>Email</Text>
                {/* The field and, beside it outside the box, the Add button (user, 2026-11-27). */}
                <View style={{ alignItems: "center", flexDirection: "row", gap: spacing.sm }}>
                <View
                  style={{
                    alignItems: "center",
                    backgroundColor: colors.surfaceRaised,
                    borderColor: form.errors.email ? colors.danger : colors.border,
                    borderRadius: 12,
                    borderWidth: form.errors.email ? 1.5 : 1,
                    flex: 1,
                    flexDirection: "row",
                    minWidth: 0,
                    overflow: "hidden",
                  }}
                >
                  <AppTextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    onChangeText={(next) => {
                      setEmailDraft(next);
                      form.clearField("email");
                    }}
                    placeholder="Add your email"
                    placeholderTextColor={colors.muted}
                    value={emailDraft}
                    style={{
                      backgroundColor: "transparent",
                      borderWidth: 0,
                      color: colors.ink,
                      flex: 1,
                      fontFamily: fonts.sans,
                      minHeight: 46,
                      paddingLeft: spacing.md,
                      paddingRight: spacing.sm,
                    }}
                  />
                </View>
                  <AnimatedPressable
                    accessibilityLabel="Add email"
                    accessibilityRole="button"
                    disabled={!emailDraft.trim() || updateRecoveryEmailState.isLoading || form.blocked}
                    onPress={() => void saveRecoveryEmail()}
                    style={{
                      alignItems: "center",
                      backgroundColor:
                        !emailDraft.trim() || updateRecoveryEmailState.isLoading || form.blocked
                          ? colors.neutralSoft
                          : colors.primary,
                      borderRadius: 12,
                      flexDirection: "row",
                      gap: spacing.xxs,
                      height: 46,
                      justifyContent: "center",
                      paddingHorizontal: spacing.md,
                    }}
                  >
                    <MailCheck
                      color={
                        !emailDraft.trim() || updateRecoveryEmailState.isLoading || form.blocked
                          ? colors.muted
                          : colors.onPrimary
                      }
                      size={15}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={{
                        color:
                          !emailDraft.trim() || updateRecoveryEmailState.isLoading || form.blocked
                            ? colors.muted
                            : colors.onPrimary,
                        fontFamily: fonts.sansBold,
                        fontSize: 13,
                      }}
                    >
                      Add
                    </Text>
                  </AnimatedPressable>
                </View>
                <FieldError message={form.errors.email} />
              </View>
            )}
        </PersonalInfoCard>
        <Divider />


        <PersonalInfoCard
          accessibilityLabel="Edit permanent address in account settings"
          flat
          icon={MapPinArt}
          onPress={() => router.push("/account-settings")}
        >
          <AddressField
            loading={identityLoading}
            pincode={identity?.permanentAddressPincode ?? null}
            requiredForTenantOnboarding={isOwnerAccount}
            value={identity?.permanentAddress ?? null}
          />
        </PersonalInfoCard>
        <Divider />

        <PersonalInfoCard flat icon={IdCardArt}>
          <ReadonlyField label="Account reference" value={shortId(user?.id)} />
        </PersonalInfoCard>
        </View>
      </View>

      {/* Tenant side only. This is the standing decision about how a PROPERTY
          may reply to an enquiry YOU made — an owner receives enquiries and
          never makes one, so on their account it was a control over something
          that cannot happen.

          Directly under the card holding the phone and email, because this is
          the section that says who is allowed to use them. Splitting the two
          across screens would put the detail in one place and the permission
          over it in another.

          md, not sm: the box under this heading is bordered, so at sm its top
          edge sat almost on the section rule and read as one doubled line. */}
      {/* My enquiries, visits and bookings moved to Tenancy tools (user, 2026-11-13). */}

      {/* Aadhaar verification, its own section above Share details (user, 2026-11-28):
          the upload option while it can be done, the verified card once it is. */}
      {isOwnerAccount || agreementPending ? null : (
        <AadhaarVerificationSection canVerify={badgeQuery.data?.canVerify === true} locked={nameLocked} verifiedTenant={verifiedTenant} />
      )}

      {isOwnerAccount ? null : (
        <View style={{ gap: spacing.md }}>
          <EnquiryReplySettings />
        </View>
      )}

      {/* Only when there is something to switch to. A switcher offering one
          option, already ticked, with a line underneath explaining that there
          is no second — that is a section whose entire content is the reason it
          should not be there.

          Gated on the count rather than the loading flag, so the common
          single-account case renders nothing at all instead of a skeleton that
          appears and then vanishes. */}
      {accounts.length > 1 ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ gap: spacing.sm }}>
            {accounts.map((account) => (
              <AccountRow account={account} active={account === activeAccount} key={account} onPress={() => switchAccount(account)} />
            ))}
          </View>
        </View>
      ) : null}

      {accounts.includes("owner") ? (
        <View style={{ gap: spacing.sm }}>
          {/* A plain title over the list, not a heading band (user, 2026-11-08), with the
              slots used. */}
          {/* The shared subheading: Sora, a fine rule, the count at its end (user, 2026-11-28). */}
          <SectionHeading
            title="Registered properties"
            trailing={ownerPropertiesQuery.isFetching && ownerPropertyCount === 0 ? null : (
              // Amber at the cap: a full allowance, not a fault.
              <Text style={[type.caption, { color: atPropertyCap ? colors.accent : colors.muted, fontFamily: fonts.sansBold }]}>
                {ownerPropertyCount}/{MAX_OWNER_PROPERTIES}
              </Text>
            )}
          />
          {/* The properties themselves, not a count of them. "3 registered
              properties" is a number an owner already knows; which three is the
              thing they came to check. */}
          {/* One card, ruled between entries — a portfolio is a list, and a card
              per property made three properties look like three unrelated
              things. The place sits opposite its name rather than under it, so
              the eye can run down either column on its own. */}
          {/* A list of properties, so a list-shaped ghost. One card stood in
              for however many rows were about to arrive. */}
          {ownerPropertiesQuery.isFetching && ownerPropertyCount === 0 ? (
            <OwnerInsetListSkeleton header={false} rows={2} />
          ) : ownerPropertyCount === 0 ? null : (
            <Card style={{ gap: 0, padding: 0 }}>
              {ownerPropertiesQuery.data?.map((property, index) => (
                <View key={property.id}>
                  {index > 0 ? <Divider /> : null}
                  <View
                    style={{
                      alignItems: "center",
                      flexDirection: "row",
                      gap: spacing.sm,
                      justifyContent: "space-between",
                      padding: spacing.md,
                    }}
                  >
                    {/* A building for each registered property (user, 2026-11-08). */}
                    <TwoBuildingsIcon color={colors.ink} size={22} strokeWidth={1.8} />
                    {/* Smaller names (user, 2026-11-08). */}
                    <FitText
                      numberOfLines={1}
                      style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 13 }}
                    >
                      {property.name}
                    </FitText>
                    {/* City, state: no country (user, 2026-11-08). */}
                    <FitText numberOfLines={1} style={[type.caption, { color: colors.muted }]}>
                      {[property.city, property.state].filter(Boolean).join(", ")}
                    </FitText>
                  </View>
                </View>
              ))}
            </Card>
          )}

          {/* The one thing an owner comes to this section to DO, so it is a
              primary button rather than another row that looks like the cards
              above it. */}
          <ActionButton
            disabled={atPropertyCap}
            icon={Plus}
            label="Register new property"
            onPress={() => router.push("/owner-register-property")}
          />
          <Text style={[type.description, { color: colors.muted }]}>
            {atPropertyCap
              ? `You are using all ${MAX_OWNER_PROPERTIES} of your property slots. Deactivate one from its property screen to register another.`
              : "Add a new PG, hostel or apartment and create its discovery profile."}
          </Text>
        </View>
      ) : null}

      <AnimatedPressable
        // Asks first (user, 2026-11-09).
        onPress={() => setConfirmLogout(true)}
        style={{
          alignItems: "center",
          backgroundColor: colors.danger,
          borderCurve: "continuous",
          borderRadius: 14,
          flexDirection: "row",
          gap: spacing.sm,
          justifyContent: "center",
          minHeight: 52,
          padding: spacing.md,
        }}
      >
        <Power color={colors.onPrimary} size={17} strokeWidth={2.2} />
        <Text style={{ color: colors.onPrimary, fontFamily: fonts.sansBold, fontSize: 14, }}>
          Log out
        </Text>
      </AnimatedPressable>

      {badgeOpen && verifiedTenant ? (
        <VerifiedTenantModal badge={verifiedTenant} onClose={() => setBadgeOpen(false)} />
      ) : null}

      <ProfileEditModal
        busy={updateProfileState.isLoading || updateRecoveryEmailState.isLoading}
        field={profileEdit}
        initialValue={profileEdit === "email" ? (emailRecoveryQuery.data?.email ?? "") : (user?.fullName ?? "")}
        onClose={() => setProfileEdit(null)}
        onSave={async (nextValue) => {
          if (profileEdit === "email") {
            await updateRecoveryEmail({ email: nextValue }).unwrap();
            setProfileEdit(null);
            toast.success("Email updated. Verify it from the link we sent.");
            return;
          }

          // A change that removes the Verified tenant badge is warned about first (2026-11-28).
          if (badgeAtRisk(identity, { fullName: nextValue })) {
            setPendingName(nextValue);
            return;
          }
          await saveName(nextValue);
        }}
      />

      {pendingName !== null ? (
        <ConfirmDialog
          confirmLabel="Change name"
          destructive
          message={BADGE_EDIT_WARNING}
          onCancel={() => setPendingName(null)}
          onConfirm={() => {
            const next = pendingName;
            setPendingName(null);
            void saveName(next).catch((caught) => toast.error(errorMessage(caught)));
          }}
          title="Remove your badge?"
        />
      ) : null}

      {/* The camera button opens this rather than jumping straight to the
          library. Removing a photo needs somewhere to live, and there was no
          second affordance on a single round button — and the account screen
          was the only picker in the app with no camera option. */}
      {photoSheetOpen ? (
        <SheetShell size="short" onClose={() => setPhotoSheetOpen(false)} title="Profile photo">
          <View style={{ gap: spacing.xs }}>
            <PhotoAction
              icon={ImageIcon}
              label="Gallery"
              onPress={() => {
                setPhotoSheetOpen(false);
                void pickProfileImage();
              }}
            />
            <PhotoAction
              icon={Camera}
              label="Take a photo"
              onPress={() => {
                setPhotoSheetOpen(false);
                void captureProfileImage();
              }}
            />
            {/* Only when there is one — otherwise it is a button that does
                nothing to a set of initials. */}
            {profileImageUri ? (
              <PhotoAction
                destructive
                icon={Trash2}
                label="Remove photo"
                onPress={() => {
                  setPhotoSheetOpen(false);
                  setConfirmRemovePhoto(true);
                }}
              />
            ) : null}
          </View>
        </SheetShell>
      ) : null}

      {/* The same full-screen viewer the property and concern carousels use,
          given a one-item list. Its dashes hide below two images, so a single
          photo needs no separate component. */}
      {photoViewerOpen && profileImageUri ? (
        <Lightbox images={[profileImageUri]} initialIndex={0} onClose={() => setPhotoViewerOpen(false)} />
      ) : null}

      {/* Confirmed rather than removed on tap: it is one tap away inside a
          sheet someone may have opened only to replace the picture. */}
      {/* The detail behind "Incomplete". It lives here rather than in the field
          because there is room for a sentence, and because what is missing is
          only worth reading once — the field's job is to say that something is. */}
      {completionInfoOpen && !profileCompletion.complete ? (
        <ConfirmDialog
          acknowledgeOnly
          bullets={profileCompletion.missing}
          // Dots, not arrows: a list of things to add (user, 2026-11-28).
          bulletDots
          confirmLabel="Got it"
          // Worded for who is reading: a tenant never onboards anyone (user, 2026-11-08).
          message={isOwnerAccount
            ? "Add these in Settings before onboarding a tenant. An agreement names you as the Landlord, so it needs them."
            : "Add the following details to complete your profile."}
          onCancel={() => setCompletionInfoOpen(false)}
          onConfirm={() => setCompletionInfoOpen(false)}
          title="Profile incomplete"
        />
      ) : null}

      {confirmRemovePhoto ? (
        <ConfirmDialog
          confirmLabel="Remove"
          destructive
          message="Your profile will show your initials instead."
          onCancel={() => setConfirmRemovePhoto(false)}
          onConfirm={() => {
            setConfirmRemovePhoto(false);
            void removeProfileImage();
          }}
          title="Remove profile photo?"
        />
      ) : null}
      {confirmLogout ? (
        <LogoutDialog
          onCancel={() => setConfirmLogout(false)}
          onConfirm={() => {
            setConfirmLogout(false);
            void handleLogout();
          }}
        />
      ) : null}
      {form.serverError ? <AlertModal message={form.serverError} onClose={form.dismissServerError} /> : null}

    </ScreenScrollView>
  );
}

/**
 * One row in the profile-photo sheet.
 *
 * <p>Outlined, not filled. The app's filled-ink rows mean "selected" in the
 * pickers; these are actions, so filling one would read as already chosen.
 * The destructive row is marked by colour alone, which is enough to slow
 * someone down without turning the sheet into a warning.
 */
function PhotoAction({
  destructive,
  icon: Icon,
  label,
  loading,
  onPress,
}: {
  destructive?: boolean;
  icon: ComponentType<LucideProps>;
  label: string;
  loading?: boolean;
  onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  const tint = destructive ? colors.danger : colors.ink;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      // A file picker's row is grey with no border (user, 2026-10-28). Remove keeps its red edge.
      style={{
        alignItems: "center",
        backgroundColor: destructive ? undefined : colors.surfaceSunken,
        borderColor: destructive ? colors.danger : "transparent",
        borderCurve: "continuous",
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: 13,
      }}
    >
      <Icon color={tint} size={18} strokeWidth={2.1} />
      <Text style={{ color: tint, fontFamily: fonts.sansMedium, fontSize: 15 }}>
        {label}
      </Text>
    </AnimatedPressable>
  );
}

function ProfileAvatar({
  busy,
  imageUri,
  name,
  onEdit,
  onView,
}: {
  busy?: boolean;
  imageUri: string | null;
  name: string;
  onEdit: () => void;
  /** Opens the full-screen view. Only reachable when there is a photo. */
  onView: () => void;
}) {
  const { colors, fonts } = useTheme();
  const initials = initialsFor(name);
  // Pressable only when there is something to enlarge, and not mid-upload —
  // otherwise it is a button over a set of initials that does nothing, and the
  // viewer would open on a local file that is about to be replaced.
  const viewable = Boolean(imageUri) && !busy;
  // Sibling of the camera button, never its parent: on web both are <button>,
  // and nesting them is invalid HTML that also hides the inner one from
  // keyboard and screen readers.
  const Circle = viewable ? AnimatedPressable : View;

  return (
    <View style={{ height: 108, width: 108 }}>
      <Circle
        {...(viewable
          ? { accessibilityLabel: "View profile photo", accessibilityRole: "button" as const, onPress: onView }
          : {})}
        style={{
          alignItems: "center",
          // A dark ring round the initials when there is no photo (user, 2026-11-28).
          borderColor: imageUri ? colors.border : colors.ink,
          borderRadius: 54,
          borderWidth: imageUri ? 1 : 2,
          height: 108,
          justifyContent: "center",
          overflow: "hidden",
          width: 108,
        }}
      >
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={{ height: 108, width: 108 }} />
        ) : (
          <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 40, letterSpacing: 0.5 }}>
            {initials}
          </Text>
        )}

        {/* Over the picture, not instead of it: the new photo is already
            showing from the device file, and swapping it for a spinner would
            hide the very thing the person just chose. */}
        {busy ? (
          <View
            style={{
              alignItems: "center",
              backgroundColor: colors.overlay,
              bottom: 0,
              justifyContent: "center",
              left: 0,
              position: "absolute",
              right: 0,
              top: 0,
            }}
          >
            <RingSpinner size={24} stroke={3} />
          </View>
        ) : null}
      </Circle>

      <AnimatedPressable
        accessibilityLabel="Change profile photo"
        accessibilityRole="button"
        disabled={busy}
        onPress={onEdit}
        style={{
          alignItems: "center",
          backgroundColor: colors.primary,
          borderColor: colors.background,
          borderRadius: 18,
          borderWidth: 2,
          bottom: -2,
          height: 36,
          justifyContent: "center",
          position: "absolute",
          right: -2,
          width: 36,
        }}
      >
        <Camera color={colors.onPrimary} size={17} strokeWidth={2.2} />
      </AnimatedPressable>
    </View>
  );
}

/** The card holding phone, email, address and reference, with a shadow like the tiles. */
function infoGroupStyle(colors: { border: string; shadow: string; surface: string }): ViewStyle {
  return {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderCurve: "continuous",
    borderRadius: radii.card,
    borderWidth: 1,
    ...cardShadow(colors.shadow),
  };
}

/**
 * One account fact as a tile, the Home wallet tile's look (user, 2026-11-08): its icon and an
 * arrow on top, then what it is in bold and its value under it.
 */
function AccountTile({
  accessibilityLabel,
  art,
  label,
  loading,
  onPress,
  value,
  valueColor,
}: {
  accessibilityLabel?: string;
  /** The tile's coloured mark, drawn as given. */
  art: ReactNode;
  label: string;
  loading?: boolean;
  onPress?: () => void;
  value: string;
  valueColor?: string;
}) {
  const { colors, fonts } = useTheme();
  const body = (
    <View
      style={{
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderCurve: "continuous",
        borderRadius: radii.card,
        borderWidth: 1,
        flex: 1,
        gap: spacing.sm,
        minHeight: 116,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "flex-start", flexDirection: "row", justifyContent: "space-between" }}>
        {art}
        {onPress ? <ChevronRight color={colors.muted} size={18} strokeWidth={2.2} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2, justifyContent: "flex-end" }}>
        <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16, lineHeight: 21 }}>
          {label}
        </FitText>
        {loading ? (
          <Skeleton height={14} width="60%" />
        ) : (
          <Text numberOfLines={1} style={{ color: valueColor ?? colors.muted, fontFamily: fonts.sansBold, fontSize: 13, lineHeight: 17 }}>
            {value}
          </Text>
        )}
      </View>
    </View>
  );
  if (!onPress) return <View style={{ flex: 1 }}>{body}</View>;
  return (
    <AnimatedPressable accessibilityLabel={accessibilityLabel ?? label} accessibilityRole="button" onPress={onPress} style={{ flex: 1 }}>
      {body}
    </AnimatedPressable>
  );
}

/**
 * A single personal-information fact, separated into its own compact card.
 *
 * <p>The white surface is deliberate: account health is communicated by the
 * value, never by washing the entire card green or red. The icon disc remains
 * neutral while status values carry their state colours.
 */
function PersonalInfoCard({
  accessibilityLabel,
  children,
  compact = false,
  flat = false,
  icon: Icon,
  onPress,
  style,
}: {
  accessibilityLabel?: string;
  children: ReactNode;
  compact?: boolean;
  /** A row inside the grouped card: no border or surface of its own. */
  flat?: boolean;
  icon: ComponentType<LucideProps>;
  onPress?: () => void;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const frame: ViewStyle = {
    alignItems: "center",
    backgroundColor: flat ? "transparent" : colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: flat ? 0 : 1,
    flexDirection: "row",
    gap: compact ? spacing.xxs : spacing.sm,
    minHeight: compact ? 94 : 78,
    minWidth: 0,
    paddingHorizontal: compact ? spacing.xs : spacing.md,
    paddingVertical: spacing.md,
  };
  // A little smaller than the settings rows (user, 2026-11-27).
  const iconSize = compact ? 28 : 30;

  const content = (
    <>
      {/* Colour art, bare, as in account settings (user, 2026-11-27). */}
      <View style={{ alignItems: "center", height: iconSize, justifyContent: "center", width: iconSize }}>
        <Icon size={iconSize} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>{children}</View>
      {onPress ? <ChevronRight color={colors.muted} size={compact ? 14 : 17} strokeWidth={2.2} /> : null}
    </>
  );

  if (onPress) {
    return (
      <AnimatedPressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        onPress={onPress}
        style={[frame, style]}
      >
        {content}
      </AnimatedPressable>
    );
  }

  return <View style={[frame, style]}>{content}</View>;
}

/**
 * One stored fact about the account.
 *
 * <p>The label is a quiet kicker rather than heavy bold: in a stack of six
 * fields the labels are scaffolding and the values are the content, and the old
 * treatment weighted them the other way round. `status` renders inside the
 * field on the right — a fact about the value belongs with the value, not on a
 * button underneath it.
 *
 * <p>Weight comes from the font family. Asking for `fontWeight` on top of a
 * loaded family gets synthetic bolding on Android.
 */
function ReadonlyField({
  compact,
  hideStatusDivider,
  label,
  loading,
  mono,
  onEdit,
  onStatusPress,
  prefix,
  status,
  value,
  valueColor,
}: {
  compact?: boolean;
  hideStatusDivider?: boolean;
  label: string;
  loading?: boolean;
  mono?: boolean;
  onEdit?: () => void;
  onStatusPress?: () => void;
  prefix?: ReactNode;
  status?: string;
  value: string;
  valueColor?: string;
}) {
  const { colors, fonts, type } = useTheme();
  const statusColor =
    status === "Verified" ? colors.jade : onStatusPress ? colors.primary : colors.muted;

  return (
    <View style={{ gap: spacing.xxs }}>
      <Text style={[type.caption, { color: colors.muted }]}>{label}</Text>
      <View
        style={{
          alignItems: "center",
          flexDirection: "row",
          gap: spacing.sm,
          minHeight: 24,
        }}
      >
        {prefix}
        {loading ? (
          <View style={{ flex: 1 }}>
            <Skeleton height={16} width="68%" />
          </View>
        ) : (
          <FitText
            minimumFontScale={0.78}
            numberOfLines={1}
            style={{
              color: valueColor ?? colors.ink,
              flex: 1,
              fontFamily: mono ? fonts.mono : fonts.sansBold,
              fontSize: compact ? 13 : 15,
            }}
          >
            {value}
          </FitText>
        )}
        {onEdit ? (
          <AnimatedPressable
            accessibilityLabel={'Edit ' + label.toLowerCase()}
            accessibilityRole="button"
            hitSlop={10}
            onPress={onEdit}
          >
            <Pencil color={colors.kicker} size={15} strokeWidth={2.2} />
          </AnimatedPressable>
        ) : null}
        {status ? (
          <>
            {hideStatusDivider ? null : (
              <View style={{ alignSelf: "stretch", backgroundColor: colors.border, width: 1 }} />
            )}
            {onStatusPress ? (
              <AnimatedPressable accessibilityRole="button" hitSlop={8} onPress={onStatusPress}>
                <Text style={[type.caption, { color: statusColor, fontFamily: fonts.sansBold }]}>
                  {status}
                </Text>
              </AnimatedPressable>
            ) : (
              <Text style={[type.caption, { color: statusColor, fontFamily: fonts.sansBold }]}>
                {status}
              </Text>
            )}
          </>
        ) : null}
      </View>
    </View>
  );
}

function AccountRow({ account, active, onPress }: { account: AccountType; active: boolean; onPress: () => void }) {
  const { colors, fonts, type } = useTheme();
  const toast = useToast();
  const Icon = account === "owner" ? PropertyIcon : account === "manager" ? ShieldCheck : Home;
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: active ? colors.borderStrong : colors.border,
        borderRadius: 16,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.md,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View
        style={{
          alignItems: "center",
          height: 42,
          justifyContent: "center",
          width: 42,
        }}
      >
        <Icon color={colors.ink} size={30} strokeWidth={1.8} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 16, }}>
          {accountLabel(account)}
        </Text>
        <Text style={[type.caption, { color: colors.muted }]}>
          {accountDescription(account)}
        </Text>
      </View>
      {/* Words, not a tick. A check mark beside the only row on the list reads
          as a control you could untick; "This account" states which one you are
          in, which is the actual question. Jade because that is the app's
          selection colour everywhere else — the tabs, the amenity boxes, the
          room type ticks. */}
      {active ? (
        <Text style={[type.caption, { color: colors.jade, fontWeight: "700" }]}>This account</Text>
      ) : (
        <ChevronRight color={colors.kicker} size={20} strokeWidth={2.2} />
      )}
    </AnimatedPressable>
  );
}

/** A row that opens another screen: the account switcher's look, with a chevron. */
function LinkRow({
  icon: Icon,
  label,
  onPress,
}: {
  icon: ComponentType<LucideProps>;
  label: string;
  onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignItems: "center",
        backgroundColor: colors.surface,
        borderColor: colors.border,
        borderRadius: 16,
        borderWidth: 1,
        flexDirection: "row",
        gap: spacing.md,
        padding: spacing.md,
        ...cardShadow(colors.shadow),
      }}
    >
      <View style={{ alignItems: "center", height: 42, justifyContent: "center", width: 42 }}>
        <Icon color={colors.ink} size={36} strokeWidth={1.8} />
      </View>
      <Text style={{ color: colors.ink, flex: 1, fontFamily: fonts.sansBold, fontSize: 16 }}>{label}</Text>
      <ChevronRight color={colors.kicker} size={20} strokeWidth={2.2} />
    </AnimatedPressable>
  );
}

/** A round, solid settings gear with evenly spaced teeth, from Ionicons, in the header's ink. */
function SettingsGlyph({ color, size }: LucideProps) {
  return <Ionicons color={color} name="settings" size={Number(size ?? 24)} />;
}

function HeaderIconButton({
  icon: Icon,
  label,
  onPress,
}: {
  icon: ComponentType<LucideProps>;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();

  return (
    <AnimatedPressable
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      // Nudged right, nearer the screen's edge (user, 2026-11-08).
      style={{ alignItems: "center", height: 44, justifyContent: "center", marginRight: -spacing.sm, width: 44 }}
    >
      <Icon color={colors.ink} size={22} strokeWidth={2.2} />
    </AnimatedPressable>
  );
}

function accessLabelFor(role: string | undefined, activeTenant: boolean, managesAnyProperty: boolean) {
  if (role === "OWNER") {
    return "Owner";
  }
  if (managesAnyProperty) {
    return "Manager";
  }
  if (activeTenant) {
    return "Tenant";
  }
  return role ? humanizeToken(role) : "-";
}

function initialsFor(name: string) {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return "KH";
  }

  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function shortId(value?: string) {
  if (!value) {
    return "-";
  }
  return value.slice(0, 8).toUpperCase();
}

function humanizeToken(value: string) {
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * A stored ISO date as dd/mm/yyyy.
 *
 * <p>Numeric, not "4 February 2004". A birth date is a value copied off an ID
 * and checked against one, so it reads the way it is printed there — and the
 * spelled-out month wrapped this field on a narrow screen while the two beside
 * it stayed on one line.
 *
 * <p>Built from the date parts by hand rather than through `toLocaleDateString`,
 * because the locale decides the ORDER: an en-IN device gives dd/mm/yyyy but the
 * same code on an en-US one silently reads back 02/04/2004 as 4 February. A date
 * of birth is not a field to leave to a device setting.
 */
function formatBirthDate(iso: string) {
  const parsed = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }

  // Local parts, not the UTC ones. `toISOString` shifts the day backwards in
  // IST for anything before 05:30, which would age everybody by a day.
  const day = String(parsed.getDate()).padStart(2, "0");
  const month = String(parsed.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${parsed.getFullYear()}`;
}

/**
 * How complete this profile is, and what is missing.
 *
 * <p>Computed from the same three facts the server gates onboarding on — a name,
 * a VERIFIED email, and a permanent address — rather than from the stored
 * `profileCompleted` flag, which only tracks whether a name was ever saved. A
 * status that said "Complete" while onboarding refused the same account would be
 * worse than showing nothing.
 *
 * <p>Date of birth and gender are deliberately excluded. They are optional, the
 * deed omits them when blank, and counting them would leave every profile
 * permanently short of complete for no reason anyone could act on.
 *
 * <p>One missing item is NAMED, because there is a single thing to go and do.
 * Several are counted, because listing three fixes in a two-word field would
 * truncate to something unreadable.
 */
function describeProfileCompletion(identity: UserIdentity | undefined) {
  // Nothing loaded yet is not the same as incomplete. Reporting a problem before
  // the answer has arrived would flash red on every open.
  if (!identity) {
    return { complete: true, missing: [] as string[] };
  }

  const missing: string[] = [];
  if (!identity.fullName?.trim()) {
    missing.push("Your full name");
  }
  if (!identity.email?.trim()) {
    missing.push("An email address");
  } else if (!identity.emailVerified) {
    missing.push("Verification of your email address");
  }
  if (!identity.permanentAddress?.trim() || !identity.permanentAddressPincode?.trim()) {
    missing.push("Your permanent address and PIN code");
  }

  return { complete: missing.length === 0, missing };
}

/**
 * Profile completion, as a state rather than a list.
 *
 * <p>The field says "Complete" or "Incomplete" and nothing else. Naming the
 * missing item inline meant a half-width field carrying "2 details missing" or a
 * truncated "Add email verificat…", which is a worse answer to "is my profile
 * done" than one word — and the detail belongs where there is room for it.
 *
 * <p>Red only when incomplete. There is something to go and do; a neutral colour
 * on the one field with an outstanding action buries it among eight facts that
 * need nothing.
 */
function CompletionField({ compact, complete, loading }: { compact?: boolean; complete: boolean; loading?: boolean }) {
  const { colors, fonts, type } = useTheme();

  return (
    <View style={{ gap: spacing.xxs }}>
      <Text style={[type.caption, { color: colors.muted }]}>Profile</Text>

      {loading ? (
        <View style={{ minHeight: 24, paddingTop: 3 }}>
          <Skeleton height={16} width="70%" />
        </View>
      ) : (
        <FitText
          minimumFontScale={0.78}
          numberOfLines={1}
          style={{
            color: complete ? colors.jade : colors.danger,
            fontFamily: fonts.sansBold,
            fontSize: compact ? 13 : 15,
            minHeight: 24,
          }}
        >
          {complete ? "Complete" : "Incomplete"}
        </FitText>
      )}
    </View>
  );
}

/**
 * The permanent address, given room to be one.
 *
 * <p>A one-line field truncated a real address to "14B Hazra Road, Bhow…", which
 * is the field on this card most likely to need checking against a document. It
 * gets its own block, wraps, and shows the PIN on its own line.
 */
function AddressField({
  loading,
  pincode,
  requiredForTenantOnboarding,
  value,
}: {
  loading?: boolean;
  pincode: string | null;
  requiredForTenantOnboarding: boolean;
  value: string | null;
}) {
  const { colors, fonts, type } = useTheme();
  const held = Boolean(value?.trim());

  return (
    <View style={{ gap: spacing.xxs }}>
      <Text style={[type.caption, { color: colors.muted }]}>Permanent address</Text>
      <View style={{ gap: 2 }}>
        {loading ? (
          <View style={{ gap: 6, paddingVertical: 2 }}>
            <Skeleton height={13} width="86%" />
            <Skeleton height={13} width="54%" />
          </View>
        ) : (
          <Text
            style={{
              color: held ? colors.ink : colors.muted,
              fontFamily: held ? fonts.sansBold : fonts.sans,
              fontSize: 14,
              fontStyle: held ? "normal" : "italic",
              lineHeight: 20,
            }}
          >
            {held
              ? value
              : requiredForTenantOnboarding
                ? "Not set, required for tenant onboarding"
                : "Not set yet"}
          </Text>
        )}
        {held && pincode?.trim() ? (
          <Text style={[type.caption, { color: colors.muted }]}>PIN {pincode}</Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * A stored phone number, shown the way the app asks for one.
 *
 * <p>Prefixed "+91" and grouped, matching the auth field's flag-and-dial-code
 * treatment. The stored value may or may not already carry the country code —
 * the server accepts both forms — so this takes the last ten digits rather than
 * trusting either shape, and a number that is not ten digits is shown as-is
 * rather than mangled into a wrong one.
 */
function formatPhone(phone: string | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (digits.length < 10) {
    return phone?.trim() || "-";
  }
  const local = digits.slice(-10);
  return `${local.slice(0, 5)} ${local.slice(5)}`;
}

/**
 * The flag and "+91", set apart by a hairline.
 *
 * <p>Copied in spirit from the auth screen's `PhoneField`: the dial code is part
 * of the number, so it sits in the same box, and the rule between them keeps the
 * two halves legible without reading as a second field.
 */
function DialCodePrefix() {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ alignItems: "center", flexDirection: "row", gap: 6 }}>
      <Text style={{ fontSize: 16 }}>{String.fromCodePoint(0x1f1ee, 0x1f1f3)}</Text>
      <Text style={{ color: colors.ink, fontFamily: fonts.sansBold, fontSize: 14 }}>+91</Text>
      <View
        style={{
          backgroundColor: colors.borderStrong,
          height: 20,
          marginLeft: spacing.xs,
          width: 1,
        }}
      />
    </View>
  );
}
