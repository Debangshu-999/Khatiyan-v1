import { useCallback, useState } from "react";
import { IdentityCardArt } from "@/components/id-card-art";
import { PinnedFooter } from "@/components/pinned-footer";
import { useBottomBarHeight } from "@/components/bottom-bar-store";
import { cardShadow } from "@/theme/shadows";
import { ListLoading } from "@/components/ring-spinner";
import { AgreementArt, AlreadyVerifiedArt, KycVerificationArt, ManualVerificationArt, SignInAppArt } from "@/components/control-art";
import { StepHero } from "@/features/owner/onboard-handover-ui";
import { Text, View } from "react-native";
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3, FileSignature, MessageCircle, ShieldCheck } from "lucide-react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useHideTabBar } from "@/components/tab-bar-visibility";
import { FooterSlotHost, useFooterSlotFilled } from "@/components/footer-slot";
import { threadRoute } from "@/features/chat/thread-route";
import { useOpenTeamThreadMutation } from "@/store/services/chat-api";
import { useToast } from "@/components/toast";

import { AnimatedPressable } from "@/components/animated-pressable";
import { Card } from "@/components/card";
import { EmptyState } from "@/components/empty-state";
import { PinnedWizardHeader, usePinnedWizardHeader } from "@/components/pinned-wizard-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { StatusIcon } from "@/components/status-icon";
import { ActionButton } from "@/features/owner/owner-ui";
import { SigningActions, SigningDeclaration, SigningOverlays, useAgreementSigning } from "@/features/compliance/agreement-acceptance-view";
import { AgreementDocument } from "@/features/compliance/agreement-document";
import { VERIFICATION_SERVICES } from "@/features/compliance/verification-services";
import { useGetMyAgreementQuery } from "@/store/services/compliance-api";
import {
  useListMyVerificationsQuery,
  useStartVerificationOtpMutation,
  useSubmitVerificationOtpMutation,
  type VerificationGrant,
} from "@/store/services/verification-api";
import { VerificationCheckFlow } from "@/features/compliance/verification-check-flow";
import { radii, spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

type StepKey = "agreement" | "verify" | "sign";

const STEPS: { key: StepKey; label: string }[] = [
  { key: "agreement", label: "Agreement" },
  { key: "verify", label: "Verification" },
  { key: "sign", label: "Sign" },
];

/**
 * Everything a new tenant has to do, in the order they have to do it.
 *
 * <p>Three steps rather than one long screen, because they are three different
 * kinds of work: reading a contract, proving who you are, and signing. Reading
 * and verifying are freely navigable — someone may want to re-read a clause
 * while half way through — but signing waits until the checks the owner asked
 * for are done, which is the whole reason they were asked for.
 */
export function TenantOnboardingSteps({ propertyName }: { propertyName: string }) {
  const { colors, fonts, type } = useTheme();
  const agreementQuery = useGetMyAgreementQuery();
  // What the owner actually ordered. An empty list is the manual route: they
  // checked an ID themselves and there is nothing here for the tenant to do.
  const verificationQuery = useListMyVerificationsQuery();
  const [step, setStep] = useState<StepKey>("agreement");
  // Once the tenant has moved on from the agreement, it keeps its tick, even
  // when they come back to re-read it. It used to lose it on return, which
  // read as if reading it again had undone something.
  const [agreementRead, setAgreementRead] = useState(false);
  const [openCheck, setOpenCheck] = useState<VerificationGrant | null>(null);
  // Bumped by Not now: the check starts again from its points, still open,
  // rather than closing to the To do card (user, 2026-11-29).
  const [checkRun, setCheckRun] = useState(0);
  const header = usePinnedWizardHeader();
  const router = useRouter();
  // The whole screen while the agreement is unsigned, so the tab bar goes
  // (user, 2026-11-28). It comes back on any other tab and once signed, when
  // this screen is gone.
  const [focused, setFocused] = useState(true);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  useHideTabBar(focused);
  // An open check's own buttons, fixed at the foot (user, 2026-11-28).
  const checkFooter = useFooterSlotFilled();
  // How far up the pinned buttons reach, measured by the footer itself.
  const footerReach = useBottomBarHeight();
  const toast = useToast();
  const [openTeamThread, openTeamThreadState] = useOpenTeamThreadMutation();
  const openingChat = openTeamThreadState.isLoading;

  /** Out of attempts (a paid check, never Aadhaar): the tenant reaches the owner in the stay's team chat. */
  async function contactOwner(tenancyId: string) {
    try {
      const opened = await openTeamThread(tenancyId).unwrap();
      if (opened.id) {
        router.push(
          threadRoute(
            opened.id,
            opened,
            "Property management team",
            "I have run out of verification attempts. Could you provide extra attempts?",
          ),
        );
      }
    } catch {
      toast.error("Could not open the chat. Try again in a moment.");
    }
  }


  /** Back a step, or Home from the first, since the tab bar is hidden here (user, 2026-11-28). */
  function goBack() {
    if (step === "sign") goToStep("verify");
    else if (step === "verify") goToStep("agreement");
    else router.navigate("/(tabs)");
  }

  /**
   * Moves between steps, closing whatever check was open.
   *
   * <p>A check left open while the tenant went back to re-read a clause used to
   * stay mounted and render underneath the agreement — an Aadhaar field at the
   * bottom of a contract.
   */
  function goToStep(next: StepKey) {
    // Into verification, the first check still to do opens on its own, no
    // tap on its To do card (user, 2026-11-29).
    setOpenCheck(
      next === "verify"
        ? (grants.find((grant) => grant.status !== "VERIFIED" && grant.status !== "EXHAUSTED") ?? null)
        : null,
    );
    if (step === "agreement" && next !== "agreement") {
      setAgreementRead(true);
    }
    setStep(next);
  }

  // Only this stay's checks. `/my` lists every check on the account, and one
  // left on an earlier stay must neither show here nor hold signing back.
  // A check with no tenancy id (a server from before 2026-09-27) is KEPT: an
  // empty list reads as "the owner checked the ID by hand", so dropping checks
  // we cannot place would tell the tenant there is nothing to do.
  const tenancyId = agreementQuery.data?.tenancyId ?? null;
  const grants = (verificationQuery.data ?? []).filter(
    (grant) => !grant.tenancyId || grant.tenancyId === tenancyId,
  );
  // Nothing ordered is not the same as nothing done. An owner who checked an ID
  // themselves has left their tenant no work, and the step says so rather than
  // showing an empty list.
  const manualRoute = grants.length === 0;
  const verificationDone = manualRoute || grants.every((grant) => grant.status === "VERIFIED");
  // Continue to signing sits pinned at the foot once there is nothing left to do here.
  // Straight after a pass too, under the result card, with no Done (user, 2026-11-29).
  const verifyFooter = step === "verify" && verificationDone;
  // Decline and Accept and sign live in the footer, outside the scroller (2026-11-28).
  // A tenant who passed an e-KYC check signs the wording that adds the
  // declaration about their own Aadhaar. A manually verified one does not
  // (user, 2026-11-28). The server makes the same choice and checks the text.
  const ekycPassed = !manualRoute && grants.some((grant) => grant.status === "VERIFIED");
  const signing = useAgreementSigning(
    ekycPassed ? "TENANCY_AGREEMENT_ACCEPTANCE_EKYC" : "TENANCY_AGREEMENT_ACCEPTANCE",
  );

  const agreement = agreementQuery.data;

  /** The three steps, always visible, so it is clear what is left and what waits. */
  function renderSteps() {
    return (
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        {STEPS.map((entry, index) => {
          const locked = entry.key === "sign" && !verificationDone;
          const current = step === entry.key;
          const done =
            (entry.key === "verify" && verificationDone) ||
            (entry.key === "agreement" && (agreementRead || step !== "agreement"));

          return (
            <AnimatedPressable
              accessibilityRole="button"
              accessibilityState={{ disabled: locked, selected: current }}
              disabled={locked}
              key={entry.key}
              onPress={() => goToStep(entry.key)}
              style={{
                alignItems: "center",
                // On the deep header (user, 2026-11-21): mint once done, even while selected,
                // white for where you are, faint for what is still ahead.
                borderBottomColor: done ? "#6EE7B7" : current ? "#FFFFFF" : "rgba(255, 255, 255, 0.28)",
                borderBottomWidth: 3,
                flex: 1,
                gap: 4,
                // A locked step is dimmed and unpressable, which says it is not
                // available. A padlock beside the word said it twice.
                opacity: locked ? 0.45 : 1,
                paddingBottom: spacing.sm,
              }}
            >
              <View style={{ alignItems: "center", flexDirection: "row", gap: 5 }}>
                {/* The app's status mark, not a bare tick: a filled disc with
                    the glyph knocked out in white, the same shape a toast and a
                    refusal use. A number said only where a step sat in a list
                    the reader could already see. */}
                {done ? <StatusIcon size={14} tone="success" /> : null}
                <Text
                  style={{
                    color: current ? "#FFFFFF" : "rgba(255, 255, 255, 0.78)",
                    fontFamily: current ? fonts.sansBold : fonts.sansMedium,
                    fontSize: 12.5,
                  }}
                >
                  {entry.label}
                </Text>
              </View>
            </AnimatedPressable>
          );
        })}
      </View>
    );
  }

  if (agreementQuery.isLoading || !agreement) {
    return (
      <ScreenScrollView safeAreaEdges={["top", "bottom"]}>
        {agreementQuery.isLoading ? (
          // The app's ring, not the system spinner that reads as a pull-to-refresh (user, 2026-11-28).
          <ListLoading />
        ) : (
          <EmptyState
            description="Your tenancy is awaiting its agreement. Ask the property owner to re-check the onboarding."
            icon={FileSignature}
            title="Agreement unavailable"
          />
        )}
      </ScreenScrollView>
    );
  }

  return (
    // The panel is absolutely positioned, so it needs a filled parent that is
    // NOT the scroller — inside one it would scroll away with the agreement,
    // which is the one thing a step bar must not do.
    <View style={{ backgroundColor: colors.background, flex: 1 }}>
      {/* The deep blue header the owner's onboarding wears (user, 2026-11-21). */}
      <PinnedWizardHeader onHeightChange={header.onHeightChange} tone="deep">
        {/* The title names the screen, the bar says where in it you are. Set
            close together they read as one stacked heading, so the bar keeps a
            clear gap of its own. */}
        <View style={{ gap: spacing.xl }}>
          {/* A back button at the left in a frosted circle, the title still centred (user, 2026-11-28). */}
          <View style={{ alignItems: "center", flexDirection: "row" }}>
            <AnimatedPressable
              accessibilityLabel="Back"
              accessibilityRole="button"
              hitSlop={8}
              onPress={goBack}
              style={{
                alignItems: "center",
                backgroundColor: "rgba(255,255,255,0.18)",
                borderColor: "rgba(255,255,255,0.28)",
                borderRadius: 19,
                borderWidth: 1,
                height: 38,
                justifyContent: "center",
                width: 38,
              }}
            >
              <ArrowLeft color="#FFFFFF" size={20} strokeWidth={2.6} />
            </AnimatedPressable>
            <FitText
              numberOfLines={1}
              style={{ color: "#FFFFFF", flex: 1, fontFamily: fonts.display, fontSize: 19, textAlign: "center" }}
            >
              Tenancy <Text style={{ color: "#BFD3FF" }}>agreement</Text>
            </FitText>
            {/* Balances the button, so the title sits in the middle of the screen. */}
            <View style={{ width: 38 }} />
          </View>
          {renderSteps()}
        </View>
      </PinnedWizardHeader>

      <ScreenScrollView
        // Cleared by the measured panel, not a guessed number. lg rather than
        // sm: the panel has a curved bottom edge, and content arriving right
        // against that curve reads as clipped instead of as passing beneath it.
        // A small foot of its own, not the 96pt a tab screen gets for the tab bar,
        // which is hidden here (user, 2026-11-28: no big gap under the card).
        contentContainerStyle={{ paddingBottom: spacing.lg, paddingTop: header.contentInset + spacing.lg }}
        // The agreement's footer covers the foot of the page (user, 2026-11-21).
        bottomPaddingCovered={step === "agreement" || step === "sign" || verifyFooter || checkFooter}
        safeAreaEdges={["top", "bottom"]}
      >
        {step === "agreement" ? (
          <>
            {/* Each step opens on the gradient with its own drawing (user, 2026-11-21). */}
            <StepHero
              icon={<AgreementArt size={36} />}
              subtitle={`${propertyName} needs you to read and accept these terms. Your stay and its billing start only after you sign.`}
              title="Read your agreement"
            />
            <AgreementDocument
              acceptedAt={agreement.acceptedAt}
              clauses={agreement.clauses}
              preamble={agreement.preamble}
            />
          </>
        ) : null}

        {step === "verify" ? (
          <>
          <StepHero
            icon={manualRoute ? <ManualVerificationArt size={36} /> : <KycVerificationArt size={36} />}
            subtitle={manualRoute
              ? "Your property checked your ID in person."
              : `${propertyName} asked for these checks. Each happens on your phone, and nobody at the property sees your numbers or codes.`}
            title="Verify your identity"
          />
          {manualRoute ? (
            <Card>
              <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md }}>
                <AlreadyVerifiedArt size={64} />
                <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 17, textAlign: "center" }}>
                  Nothing to do here
                </Text>
                <Text style={[type.description, { color: colors.muted, textAlign: "center" }]}>
                  Your verification was done by the person who onboarded you.
                </Text>
              </View>
            </Card>
            ) : (
              <View style={{ gap: spacing.md }}>

                {grants.map((grant) => {
                  const service = serviceFor(grant.serviceCode);
                  const done = grant.status === "VERIFIED";
                  // Never for Aadhaar, which has no limit on tries (2026-11-28).
                  const exhausted = grant.status === "EXHAUSTED";
                  return (
                    <View key={grant.id} style={{ gap: 6 }}>
                    <AnimatedPressable
                      accessibilityRole="button"
                      disabled={done || exhausted}
                      onPress={() => setOpenCheck(grant)}
                      style={{
                        alignItems: "center",
                        // No green outline on a passed check. The mark says it,
                        // and a bordered row said the same thing a second time
                        // in a heavier voice than the rows beside it.
                        backgroundColor: colors.surface,
                        borderColor: exhausted ? colors.danger : colors.border,
                        borderCurve: "continuous",
                        borderRadius: radii.card,
                        borderWidth: 1,
                        flexDirection: "row",
                        gap: spacing.sm,
                        paddingHorizontal: spacing.md,
                        paddingVertical: 12,
                        ...cardShadow(colors.shadow),
                      }}
                    >
                      {/* A colour art for the check, ticked once it is done (user, 2026-11-28). */}
                      {/* The identity card (user, 2026-11-28): a tick once done, an up arrow until then. */}
                      <View style={{ alignItems: "center", height: 42, justifyContent: "center", width: 42 }}>
                        <IdentityCardArt size={40} status={done ? "verified" : "upload"} />
                      </View>
                      <View style={{ flex: 1, gap: 2, minWidth: 0 }}>
                        <FitText numberOfLines={1} style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 16 }}>
                          {service.label}
                        </FitText>
                        {/* How it is done (user, 2026-11-28). Never the masked digits. */}
                        <Text style={[type.caption, { color: colors.muted }]}>
                          {done
                            ? "Verified with your Aadhaar"
                            : exhausted
                              ? "No attempts left"
                              : "Upload your e-Aadhaar PDF"}
                        </Text>
                      </View>
                      {/* The state at the card's right, centred on it, with no chevron (user, 2026-11-28). */}
                      <CheckStateChip state={done ? "done" : exhausted ? "exhausted" : "todo"} />
                    </AnimatedPressable>
                    </View>
                  );
                })}

                {/* Owner's decision, 2026-09-27: no request flow. The tenant
                    reaches the owner in chat, and the owner adds attempts from
                    the stay's card. The team thread, not a direct one: a direct
                    chat needs an active stay, and this one is still pending. */}
                {grants.some((grant) => grant.status === "EXHAUSTED") && agreement?.tenancyId ? (
                  <View style={{ gap: 4 }}>
                    <AnimatedPressable
                      accessibilityRole="link"
                      disabled={openingChat}
                      hitSlop={8}
                      onPress={() => void contactOwner(agreement.tenancyId)}
                      style={{ alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: spacing.xs }}
                    >
                      <MessageCircle color={colors.ink} size={16} strokeWidth={2.2} />
                      <Text
                        style={{
                          color: colors.ink,
                          fontFamily: fonts.sansBold,
                          fontSize: 14,
                          textDecorationLine: "underline",
                        }}
                      >
                        Contact your owner
                      </Text>
                    </AnimatedPressable>
                  </View>
                ) : null}

                {/* Said in a card of its own once every check passed (user, 2026-11-28). */}
                {/* Only after Done on the Identity verified card closes the check: first
                    that card, then this one with Continue to signing pinned (user, 2026-11-28). */}
                {verificationDone && !openCheck ? <VerificationCompletedCard /> : null}
              </View>
            )}
          </>
        ) : null}


        {step === "sign" ? (
          <>
            <StepHero
              icon={<SignInAppArt size={36} />}
              subtitle="You are signing the agreement you read. A code goes to your phone to confirm it is you."
              title="Sign your agreement"
            />
            {/* More of the declaration now the tab bar is gone (user, 2026-11-28). */}
            <SigningDeclaration previewLines={9} signing={signing} />
          </>
        ) : null}

        {/* Under the list it came from, and nowhere else. Rendered outside the
            step conditionals it stayed mounted when the tenant went back to read
            a clause, which put an Aadhaar field at the foot of their contract. */}
        {/* Its own stack of layers, unmounted the moment it closes — which is
            what makes reopening start from the instructions again rather than
            dropping somebody back into a half-finished attempt. */}
        {step === "verify" && openCheck ? (
          <VerificationCheckFlow
            grant={openCheck}
            key={`${openCheck.id}-${checkRun}`}
            onClose={() => setCheckRun((run) => run + 1)}
            onVerified={() => setOpenCheck(null)}
          />
        ) : null}
        {/* Last in the scroller: exactly the pinned buttons' measured height, so
            the content clears them with no gap beyond (user, 2026-11-28). */}
        {footerReach > 0 ? <View style={{ height: footerReach }} /> : null}
      </ScreenScrollView>

      {/* Fixed at the foot while the agreement scrolls (user, 2026-11-21), on the
          screen's colour with no edge so nothing shows under it (user, 2026-11-29). */}
      {step === "agreement" ? (
        <PinnedFooter bare solid>
          <ActionButton label="Continue to verification" onPress={() => goToStep("verify")} variant="gradient" />
        </PinnedFooter>
      ) : null}
      {/* Decline and Accept and sign pinned the same bare way (user, 2026-11-28). */}
      {step === "sign" ? (
        <PinnedFooter bare solid>
          <SigningActions signing={signing} />
        </PinnedFooter>
      ) : null}
      <SigningOverlays signing={signing} />
      {step === "verify" ? <FooterSlotHost /> : null}
      {/* Pinned at the foot the same bare way, no footer bar (user, 2026-11-28). */}
      {verifyFooter ? (
        <PinnedFooter bare solid>
          <ActionButton label="Continue to signing" onPress={() => goToStep("sign")} variant="gradient" />
        </PinnedFooter>
      ) : null}
    </View>
  );
}

/** The catalogue entry behind a server-side code. */
function serviceFor(code: VerificationGrant["serviceCode"]) {
  return (
    VERIFICATION_SERVICES.find((service) => service.key === code) ?? {
      description: "An identity check",
      icon: ShieldCheck,
      label: "Identity check",
    }
  );
}

/**
 * The server's sentence, when it sent one.
 *
 * <p>Its refusals are written for the person reading them — "there is no mobile
 * number linked to this Aadhaar" is something a tenant can act on, where a
 * generic fallback is not.
 */
function errorMessage(e: unknown, fallback: string) {
  const data = (e as { data?: { message?: string } } | undefined)?.data;
  return data?.message && data.message.trim().length > 0 ? data.message : fallback;
}

/** A check's state beside its title: small, sentence case, with its icon (user, 2026-11-28). */
function CheckStateChip({ state }: { state: "done" | "exhausted" | "todo" }) {
  const { colors, fonts } = useTheme();
  const look = state === "done"
    ? { Icon: CheckCircle2, background: colors.successSoft, ink: colors.successText, label: "Verified" }
    : state === "exhausted"
      ? { Icon: AlertTriangle, background: colors.dangerSoft, ink: colors.danger, label: "No attempts left" }
      : { Icon: Clock3, background: colors.warningSoft, ink: colors.warningText, label: "To do" };
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: look.background,
        borderRadius: 999,
        flexDirection: "row",
        flexShrink: 0,
        gap: 3,
        paddingHorizontal: 7,
        paddingVertical: 2,
      }}
    >
      <look.Icon color={look.ink} size={11} strokeWidth={2.5} />
      <Text numberOfLines={1} style={{ color: look.ink, fontFamily: fonts.sansBold, fontSize: 10.5 }}>{look.label}</Text>
    </View>
  );
}

/**
 * Every check passed (user, 2026-11-28): a card of its own that says so, with the
 * green verified mark, above the pinned Continue to signing.
 */
function VerificationCompletedCard() {
  const { colors, fonts, type } = useTheme();
  return (
    <Card>
      <View style={{ alignItems: "center", gap: spacing.sm, paddingVertical: spacing.md }}>
        <AlreadyVerifiedArt size={64} />
        <Text style={{ color: colors.ink, fontFamily: fonts.display, fontSize: 18, textAlign: "center" }}>
          Verification <Text style={{ color: colors.jade }}>completed</Text>
        </Text>
        <Text style={[type.description, { color: colors.muted, textAlign: "center" }]}>
          Your identity is verified. Sign your agreement next.
        </Text>
      </View>
    </Card>
  );
}
