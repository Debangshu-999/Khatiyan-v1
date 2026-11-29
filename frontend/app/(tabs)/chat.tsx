import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FloatingAction, FloatingActions } from "@/features/chat/floating-actions";
import { EmptyChats } from "@/components/empty-art";
import { Image, ScrollView, Text, View } from "react-native";
import { MessageCircle, MessageCirclePlus, UsersRound } from "lucide-react-native";

import { LoadFailed, loadFailure } from "@/components/load-failed";
import { threadRoute } from "@/features/chat/thread-route";
import { SectionPill } from "@/components/section-pill";
import { EmptyState } from "@/components/empty-state";
import { ScreenHeader } from "@/components/screen-header";
import { ScreenScrollView } from "@/components/screen-scroll-view";
import { ListLoading } from "@/components/ring-spinner";
import { useToast } from "@/components/toast";
import { useAvailableAccounts } from "@/features/account/accounts";
import { ChatAccessListSheet } from "@/features/chat/chat-access-list-sheet";
import { ContactPicker } from "@/features/chat/contact-picker";
import { TenantPicker } from "@/features/chat/tenant-picker";
import { ThreadRow } from "@/features/chat/thread-row";
import { arrivalSide, useSectionSwipe } from "@/features/chat/use-section-swipe";
import { SlideInView } from "@/components/slide-in-view";
import { useDeleteThreadSelection } from "@/features/chat/use-delete-thread-selection";
import { errorMessage } from "@/features/forms/server-error";
import { usePropertyPermissions } from "@/features/owner/use-property-permissions";
import { useGuardedRouter } from "@/navigation/use-guarded-router";
import { useAppSelector } from "@/store/hooks";
import {
  CHAT_LIVE_OPTIONS,
  THREAD_LIST_POLL_MS,
  useListEnquiryThreadsQuery,
  useListBookingThreadsQuery,
  useListMyThreadsQuery,
  useListPersonalThreadsQuery,
  useListTenantThreadsQuery,
  useOpenDirectThreadMutation,
  useOpenTeamThreadMutation,
  type ChatThread,
} from "@/store/services/chat-api";
import { useGetMyActiveTenancyQuery } from "@/store/services/tenancy-api";
import { NUDGE_REFETCH_OPTIONS, useGetNudgeUnreadCountQuery } from "@/store/services/nudge-api";
import { spacing } from "@/theme/spacing";
import { useTheme } from "@/theme/use-theme";
import { FitText } from "@/components/fit-text";

// The top of the empty-chats artwork, the bubbles, rays and the no sign, without the tray under them (user, 2026-10-28).
const NO_CHATS_ILLUSTRATION = require("../../assets/empty-states/No-Chats-bubbles.png");

/** The empty-chats artwork, a little smaller than the empty state's usual 132 (user, 2026-10-28). */
function NoChatsArtwork() {
  return (
    <Image
      accessibilityIgnoresInvertColors
      resizeMode="contain"
      source={NO_CHATS_ILLUSTRATION}
      style={{ height: 100, marginBottom: spacing.sm - spacing.md, width: 90 }}
    />
  );
}

// BOOKINGS: chats about bookings made in the app (user, 2026-10-27).
type Section = "TENANTS" | "MINE" | "ENQUIRIES" | "BOOKINGS";
type PersonalSection = "MINE" | "ENQUIRIES" | "BOOKINGS";

/**
 * Conversations.
 *
 * <p>Three audiences, one screen. Management sees the property's sections;
 * a tenant sees their own list with the property management thread pinned; a
 * non-tenant user sees only the enquiries they were answered in.
 */
export default function ChatScreen() {
  const activeAccount = useAppSelector((state) => state.account.activeAccount);
  const isManagement = activeAccount === "owner" || activeAccount === "manager";

  return isManagement ? <ManagementChats /> : <PersonalChats />;
}

// ---------------------------------------------------------------------------
// Owner and managers
// ---------------------------------------------------------------------------

function ManagementChats() {
  const selection = useDeleteThreadSelection();
  const { colors, fonts, type } = useTheme();
  const router = useGuardedRouter();
  const toast = useToast();

  const { managedProperties, ownedProperties } = useAvailableAccounts();
  const selectedPropertyId = useAppSelector((state) => state.ownerWorkspace.selectedPropertyId);
  const properties = [...ownedProperties, ...managedProperties];
  const property =
    properties.find((candidate) => candidate.id === selectedPropertyId) ??
    (properties.length === 1 ? properties[0] : null);
  const propertyId = property?.id ?? "";

  // My chats first. The person's own conversations are what they open the tab
  // for most often, and the Tenants desk is one tap away.
  const [section, setSection] = useState<Section>("MINE");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accessListOpen, setAccessListOpen] = useState(false);

  const isOwner = useAppSelector((state) => state.account.activeAccount) === "owner";
  const permissions = usePropertyPermissions(propertyId);

  /**
   * Whether this account may work the property's tenant conversations.
   *
   * <p>
   * The owner always may, and knows it locally, so there is nothing to wait for.
   * A manager holds it only through the chat access list, which writes the CHATS
   * grant the server already checks.
   *
   * <p>
   * <b>Waits for `isReady` rather than assuming MANAGE</b>, which is the
   * opposite of what `usePropertyPermissions` does elsewhere. There the
   * optimistic answer stops a whole workspace blanking on a cold start. Here it
   * would show a manager a Tenants pill, fire a request the server refuses, and
   * then take the pill away again. Appearing a beat late is the better of the
   * two.
   */
  const canSeeTenants = isOwner || (permissions.isReady && permissions.canManage("CHATS"));

  // A manager without access must not be left standing on the section that
  // opens by default.
  useEffect(() => {
    if (!canSeeTenants && section === "TENANTS") {
      setSection("MINE");
    }
  }, [canSeeTenants, section]);

  // Sections swipe as well as tap (user, 2026-10-02); either way the new one
  // slides in from the side it lies on.
  const sectionOrder: Section[] = canSeeTenants
    ? ["MINE", "TENANTS", "ENQUIRIES", "BOOKINGS"]
    : ["MINE", "ENQUIRIES", "BOOKINGS"];
  const [arrivedFrom, setArrivedFrom] = useState<"left" | "right" | "none">("none");
  function goToSection(next: Section, from: "left" | "right" = arrivalSide(sectionOrder, section, next)) {
    if (next === section) return;
    setArrivedFrom(from);
    setSection(next);
  }
  const swipeHandlers = useSectionSwipe(sectionOrder, section, goToSection);

  // A conversation list is the one screen where stale is indistinguishable from
  // wrong: the cached copy has yesterday's previews, yesterday's unread flags
  // and yesterday's names, with nothing on the page to hint that it is old. So
  // it refetches on open, on returning to the app, on reconnect — and polls,
  // because a conversation somebody else starts arrives with no local event to
  // react to.
  const fresh = {
    ...CHAT_LIVE_OPTIONS,
    pollingInterval: THREAD_LIST_POLL_MS,
    skip: !propertyId,
  };
  // Not asked at all without access. The server refuses it, and this query
  // polls, so a refusal would repeat every few seconds for as long as the
  // screen is open.
  const tenants = useListTenantThreadsQuery(propertyId, { ...fresh, skip: !propertyId || !canSeeTenants });
  const mine = useListPersonalThreadsQuery(propertyId, fresh);
  const enquiries = useListEnquiryThreadsQuery(propertyId, fresh);
  const bookings = useListBookingThreadsQuery(propertyId, fresh);
  const [openTeamThread] = useOpenTeamThreadMutation();
  const [openDirectThread] = useOpenDirectThreadMutation();

  const active =
    section === "TENANTS" ? tenants : section === "MINE" ? mine : section === "BOOKINGS" ? bookings : enquiries;

  // The server sends every current tenant so the picker can offer them, but the
  // LIST only shows conversations that exist. A screen of "tap to start" rows is
  // a directory wearing an inbox's clothes, and it buries the two threads that
  // actually want reading.
  const threads = (active.data ?? []).filter((thread) => Boolean(thread.lastMessageAt));

  /**
   * A roster row has no thread until somebody writes, so opening one may have
   * to create it first. The mutation returns the row, which is what carries the
   * id we then navigate to.
   */
  async function openThread(thread: ChatThread) {
    if (thread.id) {
      router.push(threadRoute(thread.id, thread));
      return;
    }
    if (!thread.originId) {
      return;
    }

    try {
      const opened = await openTeamThread(thread.originId).unwrap();
      if (opened.id) {
        router.push(threadRoute(opened.id, opened));
      }
    } catch (error) {
      toast.error(errorMessage(error) || "Could not open this conversation.");
    }
  }

  async function startDirect(withUserId: string, existingThreadId: string | null) {
    setPickerOpen(false);
    if (existingThreadId) {
      router.push(`/chat/${existingThreadId}`);
      return;
    }

    try {
      const opened = await openDirectThread({ propertyId, withUserId }).unwrap();
      if (opened.id) {
        router.push(threadRoute(opened.id, opened));
      }
    } catch (error) {
      toast.error(errorMessage(error) || "Could not start this conversation.");
    }
  }

  const loadFailed = loadFailure(mine, enquiries);
  if (loadFailed) {
    return <LoadFailed error={loadFailed.error} onReload={loadFailed.reload} />;
  }

  if (!property) {
    return (
      <ScreenScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        safeAreaEdges={["top", "bottom"]}
        surface={colors.chatSurface}
      >
        <ScreenHeader title="Chats" />
        <CentredEmpty>
          <EmptyState
            compact
            description="Choose an active property from Home to see its conversations."
            icon={MessageCircle}
            title="No property selected"
          />
        </CentredEmpty>
      </ScreenScrollView>
    );
  }

  return (
    <View style={{ flex: 1 }} {...swipeHandlers}>
    <ScreenScrollView
      // The shared default invalidates a fixed set of tags that does not
      // include Chat, so without this the pull gesture spun and changed
      // nothing on the one screen where people reach for it most.
      contentContainerStyle={{ flexGrow: 1 }}
      onRefresh={async () => {
        await Promise.all([tenants.refetch(), mine.refetch(), enquiries.refetch(), bookings.refetch()]);
      }}
      safeAreaEdges={["top", "bottom"]}
      surface={colors.chatSurface}
    >
      {/* Nudges is a screen of its own, named beside the title (user, 2026-11-21). */}
      <ScreenHeader
        title="Chats"
        titleSwitch={[
          { label: "Chats", selected: true },
          { label: "Nudges", onPress: () => router.push("/owner-nudges"), selected: false },
        ]}
      />

      {/* Pills rather than tabs: Enquiries is empty until that module is wired,
          and an empty TAB reads as something failing to load where an
          unselected pill reads as a place you have not gone. */}
      {/* One row that slides sideways, never a second line, kept inside the screen's side
          padding so it never touches the edge (user, 2026-10-28). */}
      <ScrollView
        contentContainerStyle={{ gap: spacing.xs }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
      >
        <SectionPill
          count={mine.data?.filter((thread) => thread.unread).length ?? 0}
          label="My chats"
          onPress={() => goToSection("MINE")}
          selected={section === "MINE"}
        />
        {canSeeTenants ? (
          <SectionPill
            count={tenants.data?.filter((thread) => thread.unread).length ?? 0}
            label="Tenants"
            onPress={() => goToSection("TENANTS")}
            selected={section === "TENANTS"}
          />
        ) : null}
        <SectionPill
          count={enquiries.data?.filter((thread) => thread.unread).length ?? 0}
          label="Enquiries"
          onPress={() => goToSection("ENQUIRIES")}
          selected={section === "ENQUIRIES"}
        />
        <SectionPill
          count={bookings.data?.filter((thread) => thread.unread).length ?? 0}
          label="Bookings"
          onPress={() => goToSection("BOOKINGS")}
          selected={section === "BOOKINGS"}
        />
      </ScrollView>

      <SlideInView from={arrivedFrom} key={section}>
      {active.isLoading ? <ListLoading /> : null}

      {!active.isLoading && threads.length === 0 ? (
        <CentredEmpty>
          <EmptyState
            compact
            description={emptyCopy(section)}
            artworkNode={<EmptyChats size={120} />}
            title={emptyTitle(section)}
          />
        </CentredEmpty>
      ) : null}

      {threads.length > 0 ? (
        <View
          style={{
            backgroundColor: colors.surface,
            // Cancels the screen gutter so the rows run edge to edge. A list of
            // conversations is the screen, not a card sitting on it, and a
            // rounded box around it turns each row into an entry in a widget.
            marginHorizontal: -spacing.lg,
          }}
        >
          {threads.map((thread, at) => (
            <View key={thread.id ?? thread.originId ?? String(at)}>
              <ThreadRow
                onLongPress={thread.id ? () => selection.select(thread.id!) : undefined}
                onPress={() =>
                  selection.selectedId ? selection.clear() : void openThread(thread)
                }
                onDelete={selection.ask}
                selected={Boolean(thread.id) && selection.selectedId === thread.id}
                subtitle={thread.origin === "BOOKING" ? "Booking" : undefined}
                thread={thread}
              />
            </View>
          ))}
        </View>
      ) : null}
      </SlideInView>

    </ScreenScrollView>

      {/* Pinned to the screen rather than the scroll content: a list you scroll
          to the bottom of should not scroll its own "start something new" away.
          Sits outside ScreenScrollView so the tab bar does not cover it. */}
      <FloatingActions>
        {section !== "ENQUIRIES" && section !== "BOOKINGS" ? (
          <FloatingAction
            accessibilityLabel="Start a new chat"
            icon={MessageCirclePlus}
            label="New chat"
            onPress={() => setPickerOpen(true)}
          />
        ) : null}
        {/* Under New chat, and only here. Who may read the tenant desk is a
            question about THIS list, so it is asked beside the list rather than
            in a settings screen two taps away. Owner only, because granting is
            never a manager to do. */}
        {section === "TENANTS" && isOwner ? (
          <FloatingAction
            accessibilityLabel="Open the chat access list"
            icon={UsersRound}
            label="Access list"
            onPress={() => setAccessListOpen(true)}
          />
        ) : null}
      </FloatingActions>



      {/* Two pickers, because the sections open two different KINDS of thread.
          Tenants opens the shared team desk; My chats opens a private
          one-to-one. Using one picker for both would have quietly created a
          personal chat from the Tenants section, which then appears under My
          chats — started in one place, filed in another. */}
      {pickerOpen && section === "TENANTS" ? (
        <TenantPicker
          onClose={() => setPickerOpen(false)}
          onPick={(tenant) => {
            setPickerOpen(false);
            void openThread(tenant);
          }}
          tenants={tenants.data ?? []}
        />
      ) : null}

      {pickerOpen && section === "MINE" ? (
        <ContactPicker
          onClose={() => setPickerOpen(false)}
          onPick={(contact) => void startDirect(contact.userId, contact.existingThreadId)}
          propertyId={propertyId}
          roles={["OWNER", "MANAGER", "TENANT"]}
        />
      ) : null}

      {accessListOpen && propertyId ? (
        <ChatAccessListSheet onClose={() => setAccessListOpen(false)} propertyId={propertyId} />
      ) : null}
      {selection.dialog}
    </View>
  );
}

/**
 * Holds an empty state in the middle of the space left under the header.
 *
 * <p>Needs the scroll content to grow to the screen (flexGrow: 1 on the
 * ScreenScrollView's content). The empty state used to sit straight under the
 * section pills, leaving the bottom half of the screen blank.
 */
function CentredEmpty({ children }: { children: ReactNode }) {
  return <View style={{ flex: 1, justifyContent: "center" }}>{children}</View>;
}

function emptyTitle(section: Section) {
  if (section === "TENANTS") {
    return "No tenant conversations";
  }
  if (section === "BOOKINGS") {
    return "No booking chats";
  }
  return section === "MINE" ? "No personal chats" : "No enquiry chats";
}

function emptyCopy(section: Section) {
  if (section === "TENANTS") {
    return "Messages from your tenants appear here. Start one with New chat.";
  }
  if (section === "MINE") {
    return "Start one with the owner, a manager or a tenant using New chat.";
  }
  if (section === "BOOKINGS") {
    return "Chats about the bookings you handle appear here. Start one with Chat on a booking's card.";
  }
  return "Enquiries answered over chat will appear here.";
}

// ---------------------------------------------------------------------------
// Tenants and everybody else
// ---------------------------------------------------------------------------

function PersonalChats() {
  const selection = useDeleteThreadSelection();
  const { colors, fonts, type } = useTheme();
  const router = useGuardedRouter();
  const toast = useToast();
  const nudgeUnread = useGetNudgeUnreadCountQuery(undefined, NUDGE_REFETCH_OPTIONS);

  const threadsQuery = useListMyThreadsQuery(undefined, {
    ...CHAT_LIVE_OPTIONS,
    pollingInterval: THREAD_LIST_POLL_MS,
  });
  // The endpoint wraps three things; the stay and the property are both needed
  // — the stay to open the thread, the property to name it before one exists.
  const active = useGetMyActiveTenancyQuery().data;
  const tenancy = active?.tenancy ?? null;
  const property = active?.property ?? null;
  const [openTeamThread] = useOpenTeamThreadMutation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [openDirectThread] = useOpenDirectThreadMutation();

  const threads = useMemo(() => threadsQuery.data ?? [], [threadsQuery.data]);
  // The current stay's conversation (bug, 2026-11-27): a tenant who left and came
  // back has the old stay's closed thread too, and picking the first TEAM thread
  // pinned that one, so the property read as closed. Each stay has its own thread.
  const teamThread = tenancy
    ? threads.find((thread) => thread.kind === "TEAM" && thread.originId === tenancy.id) ?? null
    : threads.find((thread) => thread.kind === "TEAM") ?? null;
  // Earlier stays' conversations stay readable, with the personal ones. But a
  // tenant back at the same property sees ONE Property management chat (user,
  // 2026-11-28): that property's earlier-stay chat is not listed.
  const pastTeamThreads = threads.filter(
    (thread) => thread.kind === "TEAM" && thread !== teamThread && (!tenancy || thread.propertyId !== tenancy.propertyId),
  );
  // The same split management has: a person's own conversations, and the
  // enquiries a property answered. One list mixed both, so the chat with the
  // place someone lives sat among conversations about places they only asked
  // about.
  const personal = [
    ...threads.filter((thread) => thread.kind !== "TEAM" && thread.origin !== "ENQUIRY" && thread.origin !== "BOOKING"),
    ...pastTeamThreads,
  ];
  const enquiries = threads.filter((thread) => thread.origin === "ENQUIRY");
  // Chats about the person's own bookings (user, 2026-10-27).
  const bookingChats = threads.filter((thread) => thread.origin === "BOOKING");

  /**
   * The pinned row exists because the tenancy does, not because a conversation
   * does — so when nothing has been said there is no thread to link to and the
   * row has to be invented here, exactly as the server invents the roster rows
   * on the other side.
   */
  const pinned: ChatThread | null =
    teamThread ??
    (tenancy
      ? {
          counterpartLastReadSeq: 0,
          pendingAgreement: false,
          enquiryMessage: null,
          counterpartPhotoUrl: null,
          counterpartUserId: null,
          id: null,
          kind: "TEAM",
          lastMessageAt: null,
          lastMessageKind: null,
          lastMessagePreview: null,
          lastMessageSeq: 0,
          origin: "TENANCY",
          originId: tenancy.id,
          propertyId: tenancy.propertyId,
          status: "OPEN",
          // The property, because that is who the tenant is writing to. Once a
          // thread exists the server sends the same name, so the row does not
          // change identity the moment somebody speaks.
          title: property?.name ?? "Property management team",
          unread: false,
        }
      : null);

  async function openPinned() {
    if (pinned?.id) {
      router.push(threadRoute(pinned.id, pinned, "Property management team"));
      return;
    }
    if (!tenancy) {
      return;
    }

    try {
      const opened = await openTeamThread(tenancy.id).unwrap();
      if (opened.id) {
        router.push(threadRoute(opened.id, opened, "Property management team"));
      }
    } catch (error) {
      toast.error(errorMessage(error) || "Could not open this conversation.");
    }
  }

  async function startDirect(withUserId: string, existingThreadId: string | null) {
    setPickerOpen(false);
    if (existingThreadId) {
      router.push(`/chat/${existingThreadId}`);
      return;
    }
    if (!tenancy) {
      return;
    }

    try {
      const opened = await openDirectThread({
        propertyId: tenancy.propertyId,
        withUserId,
      }).unwrap();
      if (opened.id) {
        router.push(threadRoute(opened.id, opened));
      }
    } catch (error) {
      toast.error(errorMessage(error) || "Could not start this conversation.");
    }
  }

  // Opens on My chats for a tenant or anyone with a personal chat. Someone who
  // only ever enquired has nothing there, so they open on Enquiries instead.
  const [chosenSection, setChosenSection] = useState<PersonalSection | null>(null);
  const section: PersonalSection =
    chosenSection ??
    (pinned || personal.length > 0 || (enquiries.length === 0 && bookingChats.length === 0)
      ? "MINE"
      : enquiries.length > 0
        ? "ENQUIRIES"
        : "BOOKINGS");
  const others = section === "MINE" ? personal : section === "BOOKINGS" ? bookingChats : enquiries;
  const personalOrder: PersonalSection[] = ["MINE", "ENQUIRIES", "BOOKINGS"];
  const [personalArrivedFrom, setPersonalArrivedFrom] = useState<"left" | "right" | "none">("none");
  function goToPersonal(next: PersonalSection, from: "left" | "right" = arrivalSide(personalOrder, section, next)) {
    if (next === section) return;
    setPersonalArrivedFrom(from);
    setChosenSection(next);
  }
  const personalSwipe = useSectionSwipe(personalOrder, section, goToPersonal);
  const showPinned = section === "MINE" ? pinned : null;
  const sectionEmpty = !showPinned && others.length === 0 && !threadsQuery.isLoading;

  const loadFailed = loadFailure(threadsQuery);
  if (loadFailed) {
    return <LoadFailed error={loadFailed.error} onReload={loadFailed.reload} />;
  }

  return (
    <View style={{ flex: 1 }} {...personalSwipe}>
    <ScreenScrollView
      contentContainerStyle={{ flexGrow: 1 }}
      onRefresh={async () => {
        await threadsQuery.refetch();
      }}
      safeAreaEdges={["top", "bottom"]}
      surface={colors.chatSurface}
    >
      {/* Nudges is a screen of its own, named beside the title, with its unread count (user, 2026-11-21). */}
      <ScreenHeader
        title="Chats"
        titleSwitch={[
          { label: "Chats", selected: true },
          { count: nudgeUnread.data ?? 0, label: "Nudges", onPress: () => router.push("/nudges"), selected: false },
        ]}
      />

      {/* One row that slides sideways, never a second line, kept inside the screen's side
          padding so it never touches the edge (user, 2026-10-28). */}
      <ScrollView
        contentContainerStyle={{ gap: spacing.xs }}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
      >
        <SectionPill
          count={(pinned?.unread ? 1 : 0) + personal.filter((thread) => thread.unread).length}
          label="My chats"
          onPress={() => goToPersonal("MINE")}
          selected={section === "MINE"}
        />
        <SectionPill
          count={enquiries.filter((thread) => thread.unread).length}
          label="Enquiries"
          onPress={() => goToPersonal("ENQUIRIES")}
          selected={section === "ENQUIRIES"}
        />
        <SectionPill
          count={bookingChats.filter((thread) => thread.unread).length}
          label="Bookings"
          onPress={() => goToPersonal("BOOKINGS")}
          selected={section === "BOOKINGS"}
        />
      </ScrollView>

      <SlideInView from={personalArrivedFrom} key={section}>
      {threadsQuery.isLoading ? <ListLoading /> : null}

      {sectionEmpty ? (
        <CentredEmpty>
          <EmptyState
            compact
            description={
              section === "MINE"
                ? "Conversations with the property you rent appear here."
                : section === "BOOKINGS"
                  ? "Chats about your bookings appear here. Start one with Chat on a booking."
                  : "When a property answers your enquiry over chat, it appears here."
            }
            artworkNode={<EmptyChats size={120} />}
            title={section === "MINE" ? "No chats yet" : section === "BOOKINGS" ? "No booking chats" : "No enquiry chats"}
          />
        </CentredEmpty>
      ) : null}

      {/* Only once the list has loaded: the property row comes from the stay and
          used to sit under the skeleton (user, 2026-11-15). */}
      {!threadsQuery.isLoading && (showPinned || others.length > 0) ? (
        <View
          style={{
            backgroundColor: colors.surface,
            // No rule above the first row (user, 2026-09-27): the chips sit
            // straight on the list. Rows still draw their own rule underneath.
            // Cancels the screen gutter so the rows run edge to edge. A list of
            // conversations is the screen, not a card sitting on it, and a
            // rounded box around it turns each row into an entry in a widget.
            marginHorizontal: -spacing.lg,
          }}
        >
          {showPinned ? (
            <ThreadRow
              // The property team chat cannot be deleted (user, 2026-11-15): no hold, no bin.
              featured
              onPress={() => (selection.selectedId ? selection.clear() : void openPinned())}
              thread={showPinned}
            />
          ) : null}
          {others.map((thread) => (
            <ThreadRow
              key={thread.id ?? thread.originId}
              onLongPress={thread.id ? () => selection.select(thread.id!) : undefined}
              onPress={() => {
                if (selection.selectedId) {
                  selection.clear();
                  return;
                }
                if (thread.id) {
                  router.push(
                    threadRoute(
                      thread.id,
                      thread,
                      thread.origin === "ENQUIRY" ? "Enquiry" : thread.origin === "BOOKING" ? "Booking" : null,
                    ),
                  );
                }
              }}
              onDelete={selection.ask}
                selected={Boolean(thread.id) && selection.selectedId === thread.id}
              subtitle={thread.origin === "ENQUIRY" ? "Enquiry" : thread.origin === "BOOKING" ? "Booking" : null}
              thread={thread}
            />
          ))}
        </View>
      ) : null}
      </SlideInView>

    </ScreenScrollView>

      {/* Only a tenant has anyone to write to. A non-tenant user is here because
          somebody answered their enquiry, and there is nobody for them to start
          a conversation with — so the button is absent rather than disabled. */}
      {tenancy && section === "MINE" ? (
        <FloatingActions>
          <FloatingAction
            accessibilityLabel="Start a new chat"
            icon={MessageCirclePlus}
            label="New chat"
            onPress={() => setPickerOpen(true)}
          />
        </FloatingActions>
      ) : null}

      {pickerOpen && tenancy ? (
        <ContactPicker
          onClose={() => setPickerOpen(false)}
          onPick={(contact) => void startDirect(contact.userId, contact.existingThreadId)}
          propertyId={tenancy.propertyId}
          // A tenant reaches management and nobody else. Tenant-to-tenant is the
          // one direction that would need moderating, and nothing needs it.
          roles={["OWNER", "MANAGER"]}
          title="Message management"
        />
      ) : null}
      {selection.dialog}
    </View>
  );
}

