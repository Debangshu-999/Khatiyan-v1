import { AttachSheet } from "@/features/chat/attach-sheet";
import { RingSpinner } from "@/components/ring-spinner";
import { useAppSelector } from "@/store/hooks";
import { freshAccessToken } from "@/auth/session-refresh";
import { store } from "@/store/store";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Animated,
  BackHandler,
  Dimensions,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertTriangle, type LucideProps } from "lucide-react-native";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { LoadFailedScreen } from "@/components/load-failed";
import { CLIPBOARD_ANNOUNCES_ITSELF } from "@/lib/clipboard";
import {
  ArrowLeft,
  Copy,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Pencil,
  Send,
  X } from "lucide-react-native";
import { DeleteIcon as Trash2 } from "@/components/delete-icon";

import { AlertModal } from "@/components/alert-modal";
import { AnimatedPressable } from "@/components/animated-pressable";
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog";
import { Lightbox } from "@/components/image-carousel";
import { ChatMessagesSkeleton } from "@/components/skeletons";
import { useToast } from "@/components/toast";
import { expectedKeyboardHeight, rememberKeyboardHeight } from "@/components/use-keyboard-inset";
import { announceInputBlur, announceInputFocus, keyboardHeldByModal, onKeyboardComing, onKeyboardLeaving } from "@/components/keyboard-intent";
import { useHardwareBack } from "@/components/use-hardware-back";
import { dayDivider } from "@/features/chat/chat-time";
import { ChatAvatar } from "@/features/chat/chat-avatar";
import { MessageBubble, type MessageAnchor } from "@/features/chat/message-bubble";
import { EnquiryActionBar } from "@/features/enquiry/enquiry-action-bar";
import { EnquiryMessageRow } from "@/features/chat/enquiry-message-bubble";
import {
  AttachmentError,
  downloadAndOpenChatFile,
  saveImageToDevice,
} from "@/features/chat/attachment-actions";
import { useChatAttachments } from "@/features/chat/use-chat-attachments";
import { useChatMessages } from "@/features/chat/use-chat-messages";
import { errorMessage } from "@/features/forms/server-error";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import {
  useDeleteChatMessageMutation,
  useEditChatMessageMutation,
  useSendChatMessageMutation,
  type ChatAttachment,
  type ChatAttachmentDraft,
  type ChatMessage,
} from "@/store/services/chat-api";
import { useGetEnquiryChatActionsQuery } from "@/store/services/enquiry-chat-api";
// The floating chat bubbles keep the faint shadow without the cards' grey edges (user, 2026-11-13).
import { softShadow } from "@/theme/shadows";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

/**
 * One conversation.
 *
 * <p>Polls while it is open. The list is authoritative from the server; the
 * only local state is the draft and whichever message is being deleted.
 */
export default function ChatThreadScreen() {
  const { colors, fonts, type } = useTheme();
  const router = useGuardedRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  // The keyboard, the modals' way but on the native thread (user, 2026-11-28: the chat
  // keyboard lagged). Animating the body's padding from JS re-laid out every bubble each
  // frame. Now the composer and the list SLIDE by a native transform from the moment the
  // input takes focus, and settle on the real height when Android reports it.
  const composerLift = useRef(new Animated.Value(0)).current;
  const listLift = useRef(new Animated.Value(0)).current;
  const keyboardHeight = useRef(0);
  const restingHeight = useRef(0);
  const viewportHeight = useRef(0);
  const listViewport = useRef(0);
  const listContent = useRef(0);
  const listOffset = useRef(0);
  const screenRoot = useRef<View>(null);
  const [headerHeight, setHeaderHeight] = useState(0);
  const params = useLocalSearchParams<{
    /** A suggested first message, in the box and unsent (e.g. asking for more verification attempts). */
    draft?: string;
    photo?: string;
    subtitle?: string;
    team?: string;
    threadId: string;
    title?: string;
  }>();
  const threadId = String(params.threadId ?? "");
  const apiBaseUrl = useAppSelector((state) => state.appConfig.apiBaseUrl);

  const { append, error, loadError, loading, messages, reload, seenCountFor, thread, unreadFrom } = useChatMessages(threadId);
  // The first thing they had not seen when they arrived. Null while the first
  // page is in flight, and for a conversation never opened — where a line above
  // the very first message would be noise rather than information.
  const firstUnreadSeq =
    unreadFrom && unreadFrom > 0
      ? (messages.find((message) => message.seq > unreadFrom && !message.mine)?.seq ?? null)
      : null;
  // Params are the instant paint; the server is the truth. Without the params
  // the header would be blank for one round trip on every open, and without the
  // server it would be blank forever on a push deep link.
  const title = thread?.title ?? params.title ?? "Conversation";
  // An enquiry's conversation carries a bar of actions above the message box:
  // the handler's reading of the enquirer, a visit to schedule, ending it.
  const enquiryId = thread?.origin === "ENQUIRY" ? thread.originId : null;
  const enquiryActionsQuery = useGetEnquiryChatActionsQuery(enquiryId ?? "", { skip: !enquiryId });
  const enquiryActions = enquiryId ? enquiryActionsQuery.data : undefined;
  const refetchEnquiryActions = enquiryActionsQuery.refetch;
  const messageCount = messages.length;
  // What the bar offers follows the conversation: a reply is what makes it
  // appear, and each message can move the enquiry on the server. So it is read
  // again whenever a message arrives or is sent.
  useEffect(() => {
    if (enquiryId && messageCount > 0) {
      void refetchEnquiryActions();
    }
  }, [enquiryId, messageCount, refetchEnquiryActions]);
  // Closed on the server, or an enquiry past its date whose chat the hourly
  // sweep has not closed yet. Either way nothing more is said in it.
  const readOnly = thread?.status === "READ_ONLY" || Boolean(enquiryActions?.ended);
  const [sendMessage, sendState] = useSendChatMessageMutation();
  const [deleteMessage] = useDeleteChatMessageMutation();
  const [editMessage] = useEditChatMessageMutation();

  const { pickFiles, pickImages, sendFiles, uploading } = useChatAttachments();
  const [attachOpen, setAttachOpen] = useState(false);
  // The pinned "View enquiry message" row (user, 2026-10-03): open, how tall
  // its question is, and a back press closes it first.
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enquiryPanelHeight, setEnquiryPanelHeight] = useState(0);
  const closeEnquiryOnBack = useCallback(() => {
    setEnquiryOpen(false);
    return true;
  }, []);
  useHardwareBack(closeEnquiryOnBack, enquiryOpen);
  // Measured rather than assumed: the composer grows with a multi-line draft,
  // and the popover has to stay pinned just above whatever height it is now.
  const [composerHeight, setComposerHeight] = useState(0);
  const [draft, setDraft] = useState(typeof params.draft === "string" ? params.draft : "");
  const [selected, setSelected] = useState<ChatMessage | null>(null);
  const [anchor, setAnchor] = useState<MessageAnchor | null>(null);
  /** The picture set being viewed, and which of them is on screen. */
  const [viewing, setViewing] = useState<{ images: string[]; index: number } | null>(null);
  /** The message being rewritten. The composer becomes its editor. */
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ChatMessage | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  /**
   * Slides the composer clear of the keyboard, and the list only as far as its
   * last message needs: a short conversation has room under it, and lifting it
   * the whole way pushed its first messages under the header.
   *
   * <p>A window Android resized for the keyboard has already made that room, so
   * only the part it did not cover is slid.
   */
  const settleLift = useCallback((duration: number) => {
    const resized = Math.max(0, restingHeight.current - viewportHeight.current);
    const rise = Math.max(0, keyboardHeight.current - insets.bottom - resized);
    const freeBelow = Math.max(0, listViewport.current - (listContent.current - listOffset.current));
    const listRise = Math.max(0, rise - freeBelow);
    const ease = Easing.out(Easing.cubic);
    Animated.parallel([
      Animated.timing(composerLift, { duration, easing: ease, toValue: -rise, useNativeDriver: true }),
      Animated.timing(listLift, { duration, easing: ease, toValue: -listRise, useNativeDriver: true }),
    ]).start();
  }, [composerLift, insets.bottom, listLift]);

  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const offComing = onKeyboardComing(() => {
      if (keyboardHeldByModal()) return;
      keyboardHeight.current = expectedKeyboardHeight();
      settleLift(220);
    });
    const onShow = Keyboard.addListener("keyboardDidShow", (event) => {
      if (keyboardHeldByModal()) return;
      keyboardHeight.current = Math.max(0, Dimensions.get("screen").height - event.endCoordinates.screenY);
      rememberKeyboardHeight(keyboardHeight.current);
      settleLift(120);
    });
    const drop = () => {
      if (keyboardHeight.current === 0) return;
      keyboardHeight.current = 0;
      settleLift(200);
    };
    const offLeaving = onKeyboardLeaving(drop);
    const onHide = Keyboard.addListener("keyboardDidHide", drop);
    return () => {
      offComing();
      onShow.remove();
      offLeaving();
      onHide.remove();
    };
  }, [settleLift]);

  const scrollToEnd = useCallback(() => {
    // A frame late: the new bubble has to be laid out before there is anything
    // to scroll to.
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  }, []);

  useEffect(() => {
    if (loading || messages.length === 0) return;

    // The first scroll can run before the fetched bubbles and the screen's
    // navigation transition have both finished laying out. Settle it again
    // after a frame and after the transition so the newest message is visible.
    const frame = requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
    const timer = setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 180);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [loading, messages.length, threadId]);


  async function send() {
    const body = draft.trim();
    if (!body || sendState.isLoading) {
      return;
    }

    // Cleared optimistically so a fast second message is not blocked behind the
    // first, and restored on failure so nothing is silently lost.
    const target = editing;
    setDraft("");
    setEditing(null);
    try {
      const saved = target
        ? await editMessage({ body, messageId: target.id, threadId }).unwrap()
        : await sendMessage({ body, threadId }).unwrap();
      append(saved);
      if (!target) {
        scrollToEnd();
      }
    } catch (error) {
      setDraft(body);
      setEditing(target);
      setFailure(
        errorMessage(error) ||
          (target ? "That edit could not be saved." : "That message could not be sent. Try again."),
      );
    }
  }

  async function openFile(messageId: string, attachment: ChatAttachment) {
    try {
      await downloadAndOpenChatFile({
        apiBaseUrl,
        attachment,
        messageId,
        threadId: String(threadId),
        token: await freshAccessToken(store),
      });
    } catch (error) {
      setFailure(
        error instanceof AttachmentError
          ? error.message
          : "That file could not be downloaded. Try again.",
      );
    }
  }

  async function saveImage(imageUrl: string) {
    try {
      await saveImageToDevice(imageUrl);
      toast.success("Saved to your gallery.");
    } catch (error) {
      // A refusal, not a toast: a missing permission needs an explanation and
      // somewhere to go, and a message that disappears after three seconds is
      // neither.
      setFailure(
        error instanceof AttachmentError
          ? error.message
          : "That image could not be saved.",
      );
    }
  }

  async function copySelected() {
    const target = selected;
    setSelected(null);
    if (!target?.body) {
      return;
    }
    await Clipboard.setStringAsync(target.body);
    if (!CLIPBOARD_ANNOUNCES_ITSELF) {
      toast.success("Copied.");
    }
  }

  /**
   * Attachments send as soon as they finish uploading, carrying whatever text
   * is already typed.
   *
   * <p>They do not sit in the composer waiting for a send tap. The upload has
   * already happened by then, so holding the message back would leave an asset
   * in storage that no row points at if the draft were abandoned — and there is
   * no sweep to reclaim those.
   */
  async function attach(pick: () => Promise<{ drafts: ChatAttachmentDraft[]; error?: string }>) {
    setAttachOpen(false);
    const { drafts, error } = await pick();

    if (error) {
      setFailure(error);
      return;
    }
    if (drafts.length === 0) {
      return;
    }

    const body = draft.trim();
    setDraft("");
    try {
      const sent = await sendMessage({ attachments: drafts, body: body || undefined, threadId }).unwrap();
      append(sent);
      scrollToEnd();
    } catch (failure) {
      setDraft(body);
      setFailure(errorMessage(failure) || "That attachment could not be sent.");
    }
  }

  async function confirmDelete() {
    const target = pendingDelete;
    setPendingDelete(null);
    if (!target) {
      return;
    }

    try {
      await deleteMessage({ messageId: target.id, threadId }).unwrap();
      toast.success("Message deleted.");
    } catch (error) {
      setFailure(errorMessage(error) || "That message could not be deleted.");
    }
  }

  /**
   * What Back means here.
   *
   * <p>It unwinds the screen before leaving it. A selected message and a
   * half-written edit are both states the reader entered deliberately, and
   * dropping straight out of the thread discards the edit with no way to get it
   * back — the same press that should have said "never mind" loses the text.
   *
   * <p>Registered on the hardware button as well as the arrow, so the two
   * cannot drift apart.
   */
  const goBack = useCallback(() => {
    if (selected) {
      setSelected(null);
      return true;
    }
    if (editing) {
      setEditing(null);
      setDraft("");
      return true;
    }

    router.back();
    return true;
  }, [editing, router, selected]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener("hardwareBackPress", goBack);
      return () => subscription.remove();
    }, [goBack]),
  );

  /**
   * The newest of my messages that anyone has reached.
   *
   * <p>Reading is sequential, so this one message vouches for every one before
   * it — a receipt under each bubble repeated the same fact down the screen and
   * left the reader working out whether the lower ones meant something more.
   *
   * <p>Walked from the end because the list is in seq order, so the first hit
   * is the answer.
   */
  const lastSeenMineId = (() => {
    for (let at = messages.length - 1; at >= 0; at = at - 1) {
      const message = messages[at];
      if (message.mine && seenCountFor(message.seq) > 0) {
        return message.id;
      }
    }
    return null;
  })();

  // A failed poll keeps the conversation: only an empty screen stops here.
  if (error && messages.length === 0 && !thread) {
    return <LoadFailedScreen failure={{ error: loadError, reload }} />;
  }

  return (
    <SafeAreaView
      edges={[]}
      ref={screenRoot}
      onLayout={(event) => {
        const height = event.nativeEvent.layout.height;
        viewportHeight.current = height;
        if (keyboardHeight.current === 0) restingHeight.current = Math.max(restingHeight.current, height);
        else settleLift(80);
      }}
      style={{ backgroundColor: colors.chatSurface, flex: 1 }}
    >
      <KeyboardAvoidingView
        // Match the app's input modals: iOS uses padding, while Android uses
        // the measured keyboard inset instead of a sticky height mode.
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <View style={{ backgroundColor: colors.chatSurface, flex: 1, paddingBottom: insets.bottom }}>
        <Animated.View style={{ flex: 1, transform: [{ translateY: listLift }] }}>
        <ScrollView
          contentContainerStyle={{ paddingBottom: composerHeight + spacing.sm, paddingTop: headerHeight + spacing.sm }}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={(_width, height) => {
            listContent.current = height;
            if (!loading && messages.length > 0) {
              requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: false }));
            }
          }}
          onLayout={(event) => {
            listViewport.current = event.nativeEvent.layout.height;
          }}
          onScroll={(event) => {
            listOffset.current = event.nativeEvent.contentOffset.y;
          }}
          scrollEventThrottle={32}
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          style={{ flex: 1 }}
        >
          {loading ? <ChatMessagesSkeleton /> : null}

          {/* Management only: the server sets this for a team thread whose
              tenant has not signed their agreement yet. */}
          {!loading && thread?.pendingAgreement ? (
            <View style={{ alignItems: "center", paddingBottom: spacing.sm, paddingHorizontal: spacing.lg }}>
              <View
                style={{
                  alignItems: "center",
                  backgroundColor: colors.warningSoft,
                  borderColor: colors.warning,
                  borderCurve: "continuous",
                  borderRadius: 999,
                  borderWidth: 1,
                  flexDirection: "row",
                  gap: 6,
                  paddingHorizontal: spacing.md,
                  paddingVertical: 6,
                }}
              >
                <AlertTriangle color="#FFFFFF" fill={colors.warning} size={16} strokeWidth={2.2} />
                <Text style={[type.caption, { color: colors.warningText, fontFamily: fonts.sansBold }]}>
                  This tenant has a pending agreement signature
                </Text>
              </View>
            </View>
          ) : null}

          {/* On every chat, enquiry chats included: their question has its own
              pinned row above (user, 2026-10-03). */}
          {!loading && messages.length === 0 ? (
            <Text
              style={[
                type.description,
                {
                  color: colors.muted,
                  paddingHorizontal: spacing.xl,
                  paddingVertical: spacing.xl,
                  // Below the open question rather than under it (user, 2026-10-03).
                  paddingTop: spacing.xl + (enquiryOpen ? enquiryPanelHeight : 0),
                  textAlign: "center",
                },
              ]}
            >
              No messages yet. Say hello.
            </Text>
          ) : null}

          {messages.map((message, at) => {
            const previous = at > 0 ? messages[at - 1] : null;
            const divider = dayDivider(message.sentAt, previous?.sentAt ?? null);
            // A change of speaker gets a wider gap than the next line from the
            // same one. Even spacing makes a conversation read as one column of
            // text; the break is what separates a reply from a continuation.
            const turnChanged = previous !== null && previous.authorUserId !== message.authorUserId;
            // The message that opens a run, and so the one that gets the tail.
            // A day divider breaks a run too: two messages from the same person
            // either side of it are not one continuous thought.
            const startsRun = previous === null || turnChanged || divider !== null;
            return (
              <View key={message.id} style={{ marginTop: turnChanged ? spacing.sm : 0 }}>
                {message.seq === firstUnreadSeq ? (
                  <View
                    style={{
                      alignItems: "center",
                      flexDirection: "row",
                      gap: spacing.sm,
                      paddingHorizontal: spacing.md,
                      paddingVertical: spacing.sm,
                    }}
                  >
                    <View style={{ backgroundColor: colors.border, flex: 1, height: 1 }} />
                    <Text style={[type.caption, { color: colors.muted, fontSize: 11 }]}>
                      New messages
                    </Text>
                    <View style={{ backgroundColor: colors.border, flex: 1, height: 1 }} />
                  </View>
                ) : null}
                {divider ? (
                  <Text
                    style={[
                      type.caption,
                      { color: colors.kicker, paddingVertical: spacing.sm, textAlign: "center" },
                    ]}
                  >
                    {divider}
                  </Text>
                ) : null}
                <MessageBubble
                  editing={editing?.id === message.id}
                  message={message}
                  onLongPress={
                    message.deleted || actionRows(message) === 0
                      ? undefined
                      : (where) => {
                          // The bubble and the screen measured in the same window,
                          // so their difference is the bubble's place on this screen
                          // whatever the status bar and edge-to-edge do (2026-11-28:
                          // the menu had drifted a status bar low).
                          screenRoot.current?.measureInWindow((_x, rootY) => {
                            setAnchor({ ...where, y: where.y - rootY });
                            setSelected(message);
                          });
                        }
                  }
                  onOpenFile={(attachment) => void openFile(message.id, attachment)}
                  onOpenImage={(index) =>
                    setViewing({
                      images: message.attachments
                        .filter((attachment) => attachment.kind === "IMAGE")
                        .map((attachment) => attachment.url),
                      index,
                    })
                  }
                  seenBy={message.id === lastSeenMineId ? seenCountFor(message.seq) : undefined}
                  selected={selected?.id === message.id}
                  tail={startsRun}
                />
              </View>
            );
          })}
        </ScrollView>
        </Animated.View>

        {/* Floating over the conversation like a messenger's (user, 2026-11-13):
            a round back button and a pill with the face, the name and a line
            under it when there is one. */}
        <View
          onLayout={(event) => setHeaderHeight(event.nativeEvent.layout.height)}
          // The chat's own ground, no blur (user, 2026-11-13).
          style={{ backgroundColor: colors.chatSurface, left: 0, position: "absolute", right: 0, top: 0, zIndex: 2 }}
        >
          <View
            style={{
              alignItems: "center",
              flexDirection: "row",
              gap: spacing.sm,
              paddingBottom: spacing.sm,
              paddingHorizontal: spacing.md,
              paddingTop: insets.top + spacing.xs,
            }}
          >
            <AnimatedPressable
              accessibilityLabel="Back"
              accessibilityRole="button"
              hitSlop={6}
              onPress={goBack}
              style={{
                alignItems: "center",
                backgroundColor: colors.surface,
                // Keeps its ring, an exception to the bare back arrows (user, 2026-11-15).
                borderColor: chatEdge(colors.ink),
                borderRadius: 999,
                borderWidth: 1,
                height: 44,
                justifyContent: "center",
                width: 44,
                ...softShadow(colors.shadow, 3, 9, 0.28),
              }}
            >
              <ArrowLeft color={colors.ink} size={20} strokeWidth={2.4} />
            </AnimatedPressable>

            <View
              style={{
                alignItems: "center",
                backgroundColor: colors.surface,
                borderColor: chatEdge(colors.ink),
                borderRadius: 999,
                borderWidth: 1,
                flexDirection: "row",
                flexShrink: 1,
                gap: spacing.sm,
                minWidth: 0,
                paddingLeft: 4,
                paddingRight: spacing.md + 4,
                paddingVertical: 4,
                ...softShadow(colors.shadow, 3, 9, 0.28),
              }}
            >
              <ChatAvatar
                name={title}
                photoUrl={thread?.counterpartPhotoUrl ?? params.photo}
                size={38}
                team={
                  thread
                    ? thread.kind === "TEAM" && thread.counterpartUserId === null
                    : params.team === "1"
                }
              />
              <View style={{ flexShrink: 1, minWidth: 0 }}>
                <View style={{ alignItems: "center", flexDirection: "row", gap: 6, minWidth: 0 }}>
                  <FitText
                    numberOfLines={1}
                    style={{ color: colors.ink, flexShrink: 1, fontFamily: fonts.display, fontSize: 17, letterSpacing: -0.25 }}
                  >
                    {title}
                  </FitText>
                  {thread?.pendingAgreement ? (
                    <AlertTriangle
                      accessibilityLabel="Agreement not signed yet"
                      color="#FFFFFF"
                      fill={colors.warning}
                      size={17}
                      strokeWidth={2.2}
                    />
                  ) : null}
                </View>
                {/* The extra line under the name, when there is one. */}
                {params.subtitle ? (
                  <FitText numberOfLines={1} style={[type.caption, { color: colors.muted, fontSize: 12 }]}>
                    {params.subtitle}
                  </FitText>
                ) : null}
              </View>
            </View>
          </View>
          {/* Pinned under the header, the messages scrolling beneath it (user,
              2026-10-03). */}
          {thread?.enquiryMessage ? (
            <EnquiryMessageRow
              message={thread.enquiryMessage}
              onPanelHeight={setEnquiryPanelHeight}
              onToggle={() => setEnquiryOpen((current) => !current)}
              open={enquiryOpen}
            />
          ) : null}
        </View>

        {/* The composer floats too, on the same frosted strip. Lifted by the
            keyboard room itself: an absolute child sits on its parent's outer
            edge and ignores the body's padding, so bottom 0 left it on the nav
            bar and under the keyboard (user, 2026-11-13). */}
        <Animated.View
          onLayout={(event) => setComposerHeight(event.nativeEvent.layout.height)}
          style={{ backgroundColor: colors.chatSurface, bottom: insets.bottom, left: 0, position: "absolute", right: 0, transform: [{ translateY: composerLift }] }}
        >

        {readOnly ? (
          <View
            style={{
              paddingBottom: spacing.md,
              paddingHorizontal: spacing.md,
              paddingTop: spacing.md,
            }}
          >
            <Text style={[type.description, { color: colors.muted, textAlign: "center" }]}>
              {enquiryId
                ? "Conversation has ended"
                : thread?.origin === "BOOKING"
                  ? "This booking has ended. You can still read the chat."
                  : "This conversation is closed. You can still read it."}
            </Text>
          </View>
        ) : (
        <View>
          {enquiryActions ? (
            <EnquiryActionBar actions={enquiryActions} counterpartName={title} threadId={threadId} />
          ) : null}
          {editing ? (
            <View
              style={{
                alignItems: "center",
                flexDirection: "row",
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingTop: spacing.xs,
              }}
            >
              <Pencil color={colors.primary} size={14} strokeWidth={2.4} />
              <FitText numberOfLines={1} style={[type.caption, { color: colors.muted, flex: 1 }]}>
                Editing message
              </FitText>
              <AnimatedPressable
                accessibilityLabel="Cancel editing"
                accessibilityRole="button"
                hitSlop={10}
                onPress={() => {
                  setEditing(null);
                  setDraft("");
                }}
              >
                <X color={colors.muted} size={16} strokeWidth={2.4} />
              </AnimatedPressable>
            </View>
          ) : null}
        <View
          style={{
            alignItems: "flex-end",
            // The same ground as the message list, with no rule between them.
            // A bar in its own colour reads as a separate panel bolted on; the
            // input's own pill is enough to say where typing happens.
            flexDirection: "row",
            gap: spacing.sm,
            // Clear of the gesture bar by the keyboard room, plus a little air (user, 2026-11-13).
            paddingBottom: spacing.md,
            paddingHorizontal: spacing.md,
            paddingTop: spacing.sm,
          }}
        >
          {/* The clip lives inside the input pill, at the trailing edge. Set
              beside it, the clip and the send button competed for the same two
              margins and the field lost width to a control that is about the
              field's own contents. */}
          <View
            style={{
              alignItems: "flex-end",
              backgroundColor: colors.surface,
              borderColor: chatEdge(colors.ink),
              borderRadius: 24,
              borderWidth: 1,
              flex: 1,
              flexDirection: "row",
              minHeight: 46,
              paddingRight: 8,
              ...softShadow(colors.shadow, 3, 9, 0.28),
            }}
          >
            <TextInput
              multiline
              // The keyboard's early word, as the shared input gives it: the composer starts
              // moving as the keyboard does, not once Android reports it (user, 2026-11-13).
              onBlur={announceInputBlur}
              onChangeText={setDraft}
              onFocus={announceInputFocus}
              placeholder={editing ? "Edit message" : "Message"}
              placeholderTextColor={colors.kicker}
              style={{
                color: colors.ink,
                flex: 1,
                fontFamily: fonts.sans,
                fontSize: 15,
                maxHeight: 110,
                paddingHorizontal: spacing.md,
                paddingVertical: 11,
              }}
              value={draft}
            />

            <AnimatedPressable
              accessibilityLabel="Attach a photo or file"
              accessibilityRole="button"
              disabled={uploading || Boolean(editing)}
              hitSlop={8}
              onPress={() => setAttachOpen((open) => !open)}
              style={{ height: 44, justifyContent: "center", paddingLeft: 4, width: 28 }}
            >
              {/* Blue, because while it spins it is the only moving thing on
                  the screen and has to read as work in progress rather than as
                  an icon that has gone dim. */}
              {uploading ? (
                <RingSpinner size={20} stroke={3} />
              ) : (
                <Paperclip color={colors.muted} size={21} strokeWidth={2.2} />
              )}
            </AnimatedPressable>
          </View>

          {/* Blue once there is something to send, grey until then. The same
              height as a one-line message box, so the two sit level, and a
              taller draft leaves it resting beside the last line. */}
          <AnimatedPressable
            accessibilityLabel="Send"
            accessibilityRole="button"
            disabled={!draft.trim() || sendState.isLoading}
            onPress={() => void send()}
            style={{
              alignItems: "center",
              backgroundColor: draft.trim() ? colors.primary : colors.surfaceSunken,
              // A visible edge like the other floating controls (user, 2026-11-13).
              borderColor: draft.trim() ? colors.primary : chatEdge(colors.ink),
              borderRadius: 999,
              borderWidth: 1,
              height: 46,
              justifyContent: "center",
              width: 46,
              ...softShadow(colors.shadow, 3, 9, 0.28),
            }}
          >
            {/* The paper plane's weight sits to its upper right. Nudged down
                and left by a point so it reads as centred in the circle. */}
            <Send
              color={draft.trim() ? colors.onPrimary : colors.kicker}
              size={19}
              strokeWidth={2.3}
              style={{ marginLeft: -2, marginTop: 1 }}
            />
          </AnimatedPressable>
        </View>
        </View>
        )}
        </Animated.View>
        {/* Dims the conversation while the question is open. A tap closes it.
            Inside this area, not the row, so Android delivers the tap. */}
        {enquiryOpen ? (
          <Pressable
            accessibilityLabel="Close enquiry message"
            onPress={() => setEnquiryOpen(false)}
            style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          />
        ) : null}
        </View>
      </KeyboardAvoidingView>

      {/* Both live at screen level rather than inside the composer. Nested
          there the backdrop resolved to zero height — absoluteFill pins top to
          0, and overriding bottom to 100% leaves nothing between them — and on
          Android a child drawn outside its parent's bounds receives no touches
          at all, which would have taken the popover with it. */}
      {/* A bottom sheet, as a messenger has it (user, 2026-11-29): Files with
          Internal storage and Recent files, and Gallery in its foot bar. */}
      {attachOpen ? (
        <AttachSheet
          onClose={() => setAttachOpen(false)}
          onGallery={() => void attach(pickImages)}
          onInternalStorage={() => void attach(pickFiles)}
          onRecent={(file) => void attach(() => sendFiles([{ mimeType: file.mimeType, name: file.name, size: file.size ?? undefined, uri: file.uri }]))}
        />
      ) : null}

      {/* In this screen's own window, over everything (2026-11-28). It used a Modal,
          whose window starts at the top of the display while the bubble was
          measured in the app's window, and the conversion between the two drifted
          with every edge-to-edge change. Both are now measured here. The hardware
          back button closes it through goBack. */}
      {selected ? (
      <View style={[StyleSheet.absoluteFill, { elevation: 30, zIndex: 30 }]}>
        {/* Transparent: the selection is shown by tinting the message's own
            row, which stays visible through this window. Dimming everything
            made the conversation unreadable and buried the one message the
            menu is about. */}
        <Pressable
          accessibilityLabel="Close message actions"
          onPress={() => setSelected(null)}
          style={{ flex: 1 }}
        >
          {selected ? (
            <View
              style={{
                alignSelf: selected.mine ? "flex-end" : "flex-start",
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderCurve: "continuous",
                borderRadius: 16,
                borderWidth: 1,
                marginHorizontal: spacing.md,
                position: "absolute",
                top: menuTop(anchor, menuHeight(selected), insets.bottom, insets.top),
                // The same soft shadow on all four sides (user, 2026-11-28).
                ...softShadow(colors.shadow, 0, 18, 0.22),
                width: 220,
              }}
            >
              {/* Assembled as a list so the separators fall between rows. Built
                  inline, the last row kept a trailing rule under it whenever
                  the row after it was the one that did not apply. */}
              {messageActions(selected, {
                onCopy: () => void copySelected(),
                onDelete: () => {
                  setPendingDelete(selected);
                  setSelected(null);
                },
                onEdit: () => {
                  setDraft(selected.body ?? "");
                  setEditing(selected);
                  setSelected(null);
                },
              }).map((action, at) => (
                <View key={action.label}>
                  {at > 0 ? <View style={{ backgroundColor: colors.border, height: 1 }} /> : null}
                  <MessageAction
                    destructive={action.destructive}
                    icon={action.icon}
                    label={action.label}
                    onPress={action.onPress}
                  />
                </View>
              ))}
            </View>
          ) : null}
        </Pressable>
      </View>
      ) : null}

      {pendingDelete ? (
        <ConfirmDeleteDialog
          message="Are you sure you want to delete this message?"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => void confirmDelete()}
          title="Delete message"
        />
      ) : null}

      {viewing ? (
        <Lightbox
          actions={[{ label: "Save image", onPress: (imageUrl) => void saveImage(imageUrl) }]}
          images={viewing.images}
          initialIndex={viewing.index}
          onClose={() => setViewing(null)}
        />
      ) : null}

      {failure ? <AlertModal message={failure} onClose={() => setFailure(null)} /> : null}
    </SafeAreaView>
  );
}

function MessageAction({
  destructive,
  icon: Icon,
  label,
  onPress,
}: {
  destructive?: boolean;
  icon: React.ComponentType<LucideProps>;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const tone = destructive ? colors.danger : colors.ink;

  return (
    <AnimatedPressable
      accessibilityRole="button"
      onPress={onPress}
      style={{
        alignItems: "center",
        flexDirection: "row",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm + 3,
      }}
    >
      <Icon color={tone} size={18} strokeWidth={2.2} />
      <Text style={{ color: tone, fontSize: 14, fontWeight: "600" }}>{label}</Text>
    </AnimatedPressable>
  );
}

/**
 * Where the action menu sits: just under the held message, or just above it
 * when there is no room below.
 *
 * <p>Anchored to the message rather than the composer, because the menu is
 * about that one message — opening it at a fixed place on screen leaves the
 * reader matching a floating card to a highlighted row by eye.
 */
function menuTop(
  anchor: MessageAnchor | null,
  height: number,
  bottomInset: number,
  topInset: number,
) {
  const GAP = 6;
  const screenHeight = Dimensions.get("window").height;

  if (!anchor) {
    return screenHeight / 2 - height / 2;
  }

  // Already in this screen's space: the bubble less the screen's own place in the
  // window, measured together when it was held. No inset is added.
  const anchorY = anchor.y;

  // The composer is not an obstacle. Nothing can be typed while the menu is
  // open, so the menu is free to sit over it. Reserving its height instead sent
  // the menu upwards for the LAST message in a thread — where "above" means on
  // top of the message before it, which is the one it then appears to be about.
  const floor = screenHeight - bottomInset - height - GAP;

  const below = anchorY + anchor.height + GAP;
  if (below <= floor) {
    return below;
  }

  // The ceiling reserves the status-bar strip, because the modal spans the
  // display and the menu would otherwise sit under the clock.
  const above = anchorY - height - GAP;
  if (above >= topInset + GAP) {
    return above;
  }

  // Neither side fits, which is what a full-width photo does — it leaves no
  // clear band above or below itself. Sit at the foot of the screen rather than
  // clamping to the top inset, which drops the menu onto the picture it is
  // asking about.
  return Math.max(topInset + GAP, floor);
}

/**
 * Predicted height of the menu, from the actions it will show.
 *
 * <p>Computed rather than measured: the position has to be right on the first
 * frame. Measuring means rendering the menu somewhere wrong and moving it,
 * which the eye catches.
 */
function menuHeight(message: ChatMessage) {
  const ROW = 42;
  const rows = actionRows(message);

  return rows * ROW + Math.max(0, rows - 1) + 2;
}

/**
 * What the menu would offer for this message.
 *
 * <p>Edit is absent, not disabled, for a picture or a file: the asset is
 * already sent and already seen, so there is nothing here to rewrite. Absent
 * for someone else's message too — it was never yours.
 */
function messageActions(
  message: ChatMessage,
  handlers: { onCopy: () => void; onDelete: () => void; onEdit: () => void },
) {
  const actions: {
    destructive?: boolean;
    icon: React.ComponentType<LucideProps>;
    label: string;
    onPress: () => void;
  }[] = [];

  if (message.mine && message.attachments.length === 0) {
    actions.push({ icon: Pencil, label: "Edit", onPress: handlers.onEdit });
  }
  if (message.body) {
    actions.push({ icon: Copy, label: "Copy", onPress: handlers.onCopy });
  }
  if (message.mine) {
    actions.push({ destructive: true, icon: Trash2, label: "Delete", onPress: handlers.onDelete });
  }

  return actions;
}

/**
 * How many rows the menu will have.
 *
 * <p>Zero is possible — someone else's uncaptioned photo offers nothing — and
 * the long-press is suppressed rather than opening an empty card.
 */
function actionRows(message: ChatMessage) {
  return (
    (message.mine && message.attachments.length === 0 ? 1 : 0) +
    (message.body ? 1 : 0) +
    (message.mine ? 1 : 0)
  );
}

/** The floating controls' light edge (user, 2026-11-13): 1px at 15% ink, no 3D card edge. */
function chatEdge(ink: string) {
  return `${ink}26`;
}
