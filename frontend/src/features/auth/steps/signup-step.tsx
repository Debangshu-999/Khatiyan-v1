import { View } from "react-native";
import { User } from "lucide-react-native";

import { UserCheck } from "lucide-react-native";

import { AuthChipLink, AuthTextField, FieldSpacer, PhoneField, PrimaryButton } from "@/features/auth/auth-ui";
import { spacing } from "@/theme/spacing";

/**
 * Account creation: phone and name (no recovery email since 2026-11-28, it is
 * added and verified later from the profile). The owner/tenant role is
 * NOT chosen here — new accounts start role-less and pick their path from the
 * post-login landing. Sheet layout: fields flow under the hero; actions pin to
 * the screen bottom.
 */
export function SignupStep({
  phone,
  onPhoneChange,
  fullName,
  onFullNameChange,
  busy,
  onRegister,
  onGoToLogin,
  phoneError,
  fullNameError,
}: {
  phone: string;
  onPhoneChange: (value: string) => void;
  fullName: string;
  onFullNameChange: (value: string) => void;
  busy: boolean;
  onRegister: () => void;
  onGoToLogin: () => void;
  phoneError?: string;
  fullNameError?: string;
}) {
  return (
    <>
      {/* The fields spread into the room above the buttons rather than
          bunched under the heading, the spacers capped so a tall phone does not
          pull them apart (user, 2026-10-02). The column's own gap sits around
          each spacer too, so they never close up below it. */}
      <View style={{ flexGrow: 1, gap: spacing.md }}>
        <PhoneField label="Phone number" value={phone} onChangeText={onPhoneChange} error={phoneError} />
        <FieldSpacer />
        <AuthTextField label="Full name" value={fullName} onChangeText={onFullNameChange} placeholder="Enter your name" autoCapitalize="words" icon={User} error={fullNameError} />
      </View>
      <View style={{ gap: spacing.sm, marginTop: "auto", paddingTop: spacing.lg }}>
        <PrimaryButton label="Create account" onPress={onRegister} busy={busy} />
        <AuthChipLink icon={UserCheck} label="Already have an account?" onPress={onGoToLogin} />
      </View>
    </>
  );
}
