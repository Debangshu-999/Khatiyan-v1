package com.khatiyan.d_modules.notification.service;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.c_shared.concurrency.RecordByRecord;
import com.khatiyan.c_shared.exception.ForbiddenException;
import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.d_modules.notification.api.dto.NotificationDeviceTokenResponse;
import com.khatiyan.d_modules.notification.api.dto.NotificationResponse;
import com.khatiyan.d_modules.notification.api.dto.RegisterNotificationDeviceRequest;
import com.khatiyan.d_modules.notification.api.dto.ReleaseNotificationDeviceRequest;
import com.khatiyan.d_modules.notification.model.Notification;
import com.khatiyan.d_modules.notification.model.NotificationAudience;
import com.khatiyan.d_modules.notification.model.NotificationCategory;
import com.khatiyan.d_modules.notification.model.NotificationDeliveryMode;
import com.khatiyan.d_modules.notification.model.NotificationDeviceToken;
import com.khatiyan.d_modules.notification.model.NotificationPriority;
import com.khatiyan.d_modules.notification.model.NotificationRecipient;
import com.khatiyan.d_modules.notification.model.NotificationSubtype;
import com.khatiyan.d_modules.notification.model.PushNotification;
import com.khatiyan.d_modules.notification.repository.NotificationDeviceTokenRepository;
import com.khatiyan.d_modules.notification.repository.NotificationRecipientRepository;
import com.khatiyan.d_modules.notification.repository.NotificationRepository;
import com.khatiyan.d_modules.notification.repository.PushNotificationRepository;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;

import lombok.extern.slf4j.Slf4j;

/**
 * Application service for in-app notifications and durable push jobs.
 *
 * <p>This service creates the user-visible notification inbox rows first, then
 * creates push delivery rows that a scheduler can process safely after commit.
 */
@Slf4j
@Service
public class NotificationService {

    private static final Duration READ_NOTIFICATION_RETENTION = Duration.ofDays(30);
    private static final Duration UNREAD_NOTIFICATION_RETENTION = Duration.ofDays(90);
    private static final Duration RECENT_BUCKET = Duration.ofDays(7);
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final String ROLE_OWNER = "OWNER";
    private static final String ACCOUNT_TENANT = "tenant";
    private static final String ACCOUNT_MANAGER = "manager";
    private static final String ACCOUNT_OWNER = "owner";

    private final NotificationRepository notificationRepository;
    private final NotificationRecipientRepository notificationRecipientRepository;
    private final PushNotificationRepository pushNotificationRepository;
    private final NotificationDeviceTokenRepository notificationDeviceTokenRepository;
    private final TenancyModule tenancyModule;
    private final PropertyModule propertyModule;

    /** Its scheduled jobs work one record at a time (2026-09-28). */
    private final RecordByRecord recordByRecord;

    public NotificationService(
            NotificationRepository notificationRepository,
            NotificationRecipientRepository notificationRecipientRepository,
            PushNotificationRepository pushNotificationRepository,
            NotificationDeviceTokenRepository notificationDeviceTokenRepository,
            TenancyModule tenancyModule,
            PropertyModule propertyModule,
            RecordByRecord recordByRecord) {
        this.propertyModule = propertyModule;
        this.recordByRecord = recordByRecord;
        this.notificationRepository = notificationRepository;
        this.notificationRecipientRepository = notificationRecipientRepository;
        this.pushNotificationRepository = pushNotificationRepository;
        this.notificationDeviceTokenRepository = notificationDeviceTokenRepository;
        this.tenancyModule = tenancyModule;
    }

    /**
     * Creates one notification for one user (legacy signature — no subtype or
     * structured data; used by reminder pipeline).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUser(
            UUID userId,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            UUID sourceId,
            NotificationDeliveryMode deliveryMode) {
        createNotification(List.of(userId), title, body, category, priority, null, sourceId, Map.of(), deliveryMode, null);
    }

    /**
     * Legacy signature with an explicit audience — used by the reminder pipeline
     * so scheduled reminders land in the correct workspace.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUser(
            UUID userId,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            UUID sourceId,
            NotificationDeliveryMode deliveryMode,
            NotificationAudience audience) {
        createNotification(List.of(userId), title, body, category, priority, null, sourceId, Map.of(), deliveryMode, audience);
    }

    /**
     * Creates one shared notification and one recipient/push row per user
     * (legacy signature).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUsers(
            Collection<UUID> userIds,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            UUID sourceId,
            NotificationDeliveryMode deliveryMode) {
        createNotification(userIds, title, body, category, priority, null, sourceId, Map.of(), deliveryMode, null);
    }

    /**
     * Full signature with subtype and structured data — used by event
     * listeners that produce richly-contextual notifications.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUser(
            UUID userId,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            NotificationSubtype subtype,
            UUID sourceId,
            Map<String, String> data,
            NotificationDeliveryMode deliveryMode) {
        createNotification(List.of(userId), title, body, category, priority, subtype, sourceId, data, deliveryMode, null);
    }

    /**
     * Full signature with subtype and structured data for multi-recipient
     * fan-out.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUsers(
            Collection<UUID> userIds,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            NotificationSubtype subtype,
            UUID sourceId,
            Map<String, String> data,
            NotificationDeliveryMode deliveryMode) {
        createNotification(userIds, title, body, category, priority, subtype, sourceId, data, deliveryMode, null);
    }

    /**
     * Structured fan-out with an explicit audience — used by dispatchers that
     * send the same subtype to both tenants and management (e.g. tenancy
     * lifecycle), where the subtype alone can't decide the workspace.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUser(
            UUID userId,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            NotificationSubtype subtype,
            UUID sourceId,
            Map<String, String> data,
            NotificationDeliveryMode deliveryMode,
            NotificationAudience audience) {
        createNotification(List.of(userId), title, body, category, priority, subtype, sourceId, data, deliveryMode, audience);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void notifyUsers(
            Collection<UUID> userIds,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            NotificationSubtype subtype,
            UUID sourceId,
            Map<String, String> data,
            NotificationDeliveryMode deliveryMode,
            NotificationAudience audience) {
        createNotification(userIds, title, body, category, priority, subtype, sourceId, data, deliveryMode, audience);
    }

    /**
     * Every notification that names a property carries the property's name too
     * (user, 2026-11-27). Payment, billing and damage notifications wrote only
     * the id, so their cards showed no property while the others did. A name the
     * listener already gave is kept, and a property that is gone adds nothing.
     */
    private Map<String, String> withPropertyName(Map<String, String> data) {
        if (data == null || data.containsKey("propertyName") || !data.containsKey("propertyId")) {
            return data;
        }
        UUID propertyId;
        try {
            propertyId = UUID.fromString(data.get("propertyId"));
        } catch (IllegalArgumentException malformed) {
            return data;
        }
        return propertyModule.findActiveProperties(List.of(propertyId)).stream()
                .findFirst()
                .map(property -> {
                    Map<String, String> named = new LinkedHashMap<>(data);
                    named.put("propertyName", property.name());
                    return named;
                })
                .orElse(data);
    }

    private void createNotification(
            Collection<UUID> userIds,
            String title,
            String body,
            NotificationCategory category,
            NotificationPriority priority,
            NotificationSubtype subtype,
            UUID sourceId,
            Map<String, String> data,
            NotificationDeliveryMode deliveryMode,
            NotificationAudience audienceOverride) {
        if (userIds == null || userIds.isEmpty()) {
            log.debug("Notification skipped because recipient list is empty category={} sourceId={}", category, sourceId);
            return;
        }
        NotificationDeliveryMode resolvedDeliveryMode =
                deliveryMode == null ? NotificationDeliveryMode.IN_APP_ONLY : deliveryMode;
        // Explicit audience wins; otherwise infer the workspace from the subtype.
        NotificationAudience audience =
                audienceOverride != null ? audienceOverride : NotificationAudience.forSubtype(subtype);

        Instant now = Instant.now();
        Notification notification = Notification.create(title, body, category, priority, subtype, sourceId, withPropertyName(data));
        Notification savedNotification = notificationRepository.save(notification);

        List<NotificationRecipient> recipients = userIds.stream()
                .distinct()
                .map(userId -> {
                    NotificationRecipient recipient = NotificationRecipient.create(savedNotification, userId, audience);
                    // Push-only rows are archived before they are ever seen: the
                    // feed queries all filter on archivedAt, so this is what
                    // keeps them out of the queue while still producing a push.
                    if (!resolvedDeliveryMode.isInAppVisible()) {
                        recipient.archive(now);
                    }
                    return recipient;
                })
                .toList();

        List<NotificationRecipient> savedRecipients = notificationRecipientRepository.saveAll(recipients);

        int pushCount = 0;
        if (resolvedDeliveryMode.isPushEnabled()) {
            List<PushNotification> pushNotifications = savedRecipients.stream()
                    .map(recipient -> PushNotification.create(recipient, now))
                    .toList();

            pushNotificationRepository.saveAll(pushNotifications);
            pushCount = pushNotifications.size();
        }

        log.info(
                "Notification created notificationId={} category={} priority={} deliveryMode={} recipients={} pushJobs={}",
                savedNotification.getId(),
                category,
                priority,
                resolvedDeliveryMode,
                savedRecipients.size(),
                pushCount);
    }

    /**
     * Lists the authenticated user's non-archived notification inbox.
     */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listMyNotifications(UUID userId) {
        return notificationRecipientRepository.findVisibleByUserId(userId)
                .stream()
                .map(recipient -> NotificationResponse.from(recipient))
                .toList();
    }

    /**
     * Counts unread, non-archived notifications for the authenticated user.
     */
    @Transactional(readOnly = true)
    public long countMyUnreadNotifications(UUID userId) {
        return notificationRecipientRepository.countUnreadByUserId(userId);
    }

    /**
     * Tenancy-scoped recent feed (last 7 days). For users with an active
     * tenancy, only notifications created on/after the tenancy start are
     * returned, so notifications from past tenancies stay out. For OWNERs,
     * all of their notifications in the last 7 days are returned. For USERs
     * without an active tenancy, returns an empty list.
     */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listMyRecentNotifications(UUID userId, String account, String role) {
        return listMyRecentNotifications(userId, account, role, null);
    }

    /**
     * The recent feed for one property (P3.10, 2026-11-27): rows for another
     * property are left out, account-level rows stay. Management only.
     */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listMyRecentNotifications(UUID userId, String account, String role, UUID propertyId) {
        Optional<Instant> floor = resolveScopeFloor(userId, account, role);
        if (floor.isEmpty()) {
            return List.of();
        }

        Instant recentBoundary = Instant.now().minus(RECENT_BUCKET);
        Instant since = floor.get().isAfter(recentBoundary) ? floor.get() : recentBoundary;
        NotificationAudience audience = audienceForAccount(account);

        List<NotificationRecipient> rows = audience == null
                ? notificationRecipientRepository.findVisibleByUserIdSince(userId, since)
                : notificationRecipientRepository.findVisibleByUserIdSinceAndAudience(userId, since, audience);
        return rows.stream().filter(row -> inPropertyScope(row, audience, propertyId)).map(NotificationResponse::from).toList();
    }

    /**
     * Tenancy-scoped older feed (older than 7 days, still within the current
     * tenancy window for USERs). Used by the "older notifications" screen.
     */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listMyOlderNotifications(UUID userId, String account, String role) {
        return listMyOlderNotifications(userId, account, role, null);
    }

    /** The older feed for one property (P3.10, 2026-11-27). */
    @Transactional(readOnly = true)
    public List<NotificationResponse> listMyOlderNotifications(UUID userId, String account, String role, UUID propertyId) {
        Optional<Instant> floor = resolveScopeFloor(userId, account, role);
        if (floor.isEmpty()) {
            return List.of();
        }

        Instant recentBoundary = Instant.now().minus(RECENT_BUCKET);
        if (!floor.get().isBefore(recentBoundary)) {
            // The whole tenancy window is inside the last 7 days — no older bucket.
            return List.of();
        }

        NotificationAudience audience = audienceForAccount(account);
        List<NotificationRecipient> rows = audience == null
                ? notificationRecipientRepository.findVisibleByUserIdBetween(userId, floor.get(), recentBoundary)
                : notificationRecipientRepository.findVisibleByUserIdBetweenAndAudience(userId, floor.get(), recentBoundary, audience);
        return rows.stream().filter(row -> inPropertyScope(row, audience, propertyId)).map(NotificationResponse::from).toList();
    }

    /**
     * Tenancy-scoped unread count for the bell badge — counts unread visible
     * notifications in the current scope across both recent and older buckets.
     */
    @Transactional(readOnly = true)
    public long countMyCurrentUnreadNotifications(UUID userId, String account, String role) {
        return countMyCurrentUnreadNotifications(userId, account, role, null);
    }

    /**
     * The bell's unread count for one property (P3.10, 2026-11-27), counted on the
     * server so the app no longer downloads both feeds to count them.
     */
    @Transactional(readOnly = true)
    public long countMyCurrentUnreadNotifications(UUID userId, String account, String role, UUID propertyId) {
        Optional<Instant> floor = resolveScopeFloor(userId, account, role);
        if (floor.isEmpty()) {
            return 0L;
        }
        NotificationAudience audience = audienceForAccount(account);
        if (propertyId != null && audience == NotificationAudience.MANAGEMENT) {
            return notificationRecipientRepository.countUnreadInPropertyScope(
                    userId, floor.get(), audience.name(), propertyId.toString());
        }
        return audience == null
                ? notificationRecipientRepository.countUnreadByUserIdSince(userId, floor.get())
                : notificationRecipientRepository.countUnreadByUserIdSinceAndAudience(userId, floor.get(), audience);
    }

    /**
     * Resolves the "since" floor for the current notification scope.
     *
     * <ul>
     *   <li>OWNER -> {@link Instant#EPOCH} (no floor, see everything).</li>
     *   <li>USER with active tenancy -> start-of-day in IST on the tenancy
     *       start date.</li>
     *   <li>USER without active tenancy -> empty (caller returns empty feed).</li>
     * </ul>
     */
    /**
     * Only a management feed is scoped by property; a row with no property
     * (account-level) belongs to every property's feed.
     */
    private static boolean inPropertyScope(NotificationRecipient row, NotificationAudience audience, UUID propertyId) {
        if (propertyId == null || audience != NotificationAudience.MANAGEMENT) {
            return true;
        }
        Map<String, String> data = row.getNotification().getData();
        String rowProperty = data == null ? null : data.get("propertyId");
        return rowProperty == null || rowProperty.equals(propertyId.toString());
    }

    private NotificationAudience audienceForAccount(String account) {
        if (account == null || account.isBlank()) {
            return null;
        }
        return ACCOUNT_TENANT.equalsIgnoreCase(account) ? NotificationAudience.TENANT : NotificationAudience.MANAGEMENT;
    }

    private Optional<Instant> resolveScopeFloor(UUID userId, String account, String role) {
        // Management workspaces see all-time; the tenant workspace is scoped to
        // the current tenancy window. When no account is supplied we fall back
        // to the JWT role for backward compatibility.
        boolean management = ACCOUNT_MANAGER.equalsIgnoreCase(account)
                || ACCOUNT_OWNER.equalsIgnoreCase(account)
                || (account == null && ROLE_OWNER.equalsIgnoreCase(role));
        if (management) {
            return Optional.of(Instant.EPOCH);
        }

        // The window opens at the stay's start, or when it was created if that
        // is earlier. A pending or future stay starts after it was made: with
        // the start date alone the floor sat in the future and the feed showed
        // nothing at all, not even what was sent about the pending stay (seen
        // 2026-09-27).
        return tenancyModule.findActiveByUserId(userId)
                .map(tenancy -> {
                    Instant start = tenancy.startDate() == null
                            ? Instant.EPOCH
                            : tenancy.startDate().atStartOfDay(IST).toInstant();
                    return tenancy.createdAt() != null && tenancy.createdAt().isBefore(start)
                            ? tenancy.createdAt()
                            : start;
                })
                .or(() -> Optional.of(Instant.EPOCH));
    }

    /**
     * Marks one notification as read for the authenticated user.
     */
    @Transactional
    public NotificationResponse markRead(UUID userId, UUID recipientId) {
        NotificationRecipient recipient = getUserRecipient(userId, recipientId);
        recipient.markRead(Instant.now());

        log.info("Notification marked read recipientId={} userId={}", recipientId, userId);
        return NotificationResponse.from(recipient);
    }

    /**
     * Marks all currently visible notifications as read for the authenticated user.
     */
    @Transactional
    public void markAllRead(UUID userId, String account) {
        Instant now = Instant.now();

        NotificationAudience audience = audienceForAccount(account);
        List<NotificationRecipient> recipients = audience == null
                ? notificationRecipientRepository.findVisibleByUserId(userId)
                : notificationRecipientRepository.findVisibleByUserIdAndAudience(userId, audience);
        recipients.forEach(recipient -> recipient.markRead(now));

        log.info("All visible notifications marked read userId={} account={} count={}", userId, account, recipients.size());
    }

    /**
     * Archives one notification for the authenticated user, and marks it read.
     *
     * <p>
     * Filing something away is reading it. Left unread, an archived alert kept
     * feeding the bell's badge from a queue the reader can no longer see, so
     * the only way to clear the count was to un-archive and read it — and the
     * badge is now the ONLY unread indicator the app has.
     */
    @Transactional
    public void archive(UUID userId, UUID recipientId) {
        Instant now = Instant.now();
        NotificationRecipient recipient = getUserRecipient(userId, recipientId);
        recipient.markRead(now);
        recipient.archive(now);

        log.info("Notification archived recipientId={} userId={}", recipientId, userId);
    }

    /**
     * Registers or refreshes a push token sent by the client app.
     */
    @Transactional
    public NotificationDeviceTokenResponse registerDevice(UUID userId, RegisterNotificationDeviceRequest request) {
        Instant now = Instant.now();

        notificationDeviceTokenRepository.upsertDeviceToken(
                UUID.randomUUID(),
                userId,
                request.provider().name(),
                request.providerToken(),
                request.platform().name(),
                now);

        NotificationDeviceToken saved = notificationDeviceTokenRepository
                .findByProviderAndProviderToken(request.provider(), request.providerToken())
                .orElseThrow(() -> new NotFoundException("NotificationDeviceToken", request.providerToken()));

        log.info(
                "Notification device registered tokenId={} userId={} provider={} platform={}",
                saved.getId(),
                userId,
                saved.getProvider(),
                saved.getPlatform());

        return NotificationDeviceTokenResponse.from(saved);
    }

    /**
     * Lists active push tokens for the authenticated user.
     */
    @Transactional(readOnly = true)
    public List<NotificationDeviceTokenResponse> listMyDevices(UUID userId) {
        return notificationDeviceTokenRepository.findActiveByUserId(userId)
                .stream()
                .map(token -> NotificationDeviceTokenResponse.from(token))
                .toList();
    }

    /**
     * Deactivates a push token owned by the authenticated user.
     */
    @Transactional
    public void deactivateDevice(UUID userId, UUID tokenId) {
        NotificationDeviceToken token = notificationDeviceTokenRepository.findById(tokenId)
                .orElseThrow(() -> new NotFoundException("NotificationDeviceToken", tokenId));

        if (!token.getUserId().equals(userId)) {
            throw new ForbiddenException("You cannot manage this notification device");
        }

        token.deactivate();

        log.info("Notification device deactivated tokenId={} userId={}", tokenId, userId);
    }

    /**
     * Switches off this phone's token at sign-out, when it is the caller's.
     *
     * <p>Silent when the token is unknown or bound to someone else: the answer
     * must not tell a caller whose phone a token is.
     */
    @Transactional
    public void releaseDevice(UUID userId, ReleaseNotificationDeviceRequest request) {
        notificationDeviceTokenRepository
                .findByProviderAndProviderToken(request.provider(), request.providerToken())
                .filter(token -> token.getUserId().equals(userId))
                .ifPresent(token -> {
                    token.deactivate();
                    log.info("Notification device released at sign-out tokenId={} userId={}", token.getId(), userId);
                });
    }

    /**
     * Archives old notification recipient rows based on the retention policy.
     */
    public int archiveOldNotifications() {
        Instant now = Instant.now();
        Instant readCutoff = now.minus(READ_NOTIFICATION_RETENTION);
        Instant unreadCutoff = now.minus(UNREAD_NOTIFICATION_RETENTION);

        List<UUID> readRecipients = notificationRecipientRepository.findReadBeforeForArchival(readCutoff)
                .stream().map(NotificationRecipient::getId).toList();
        List<UUID> unreadRecipients = notificationRecipientRepository.findUnreadBeforeForArchival(unreadCutoff)
                .stream().map(NotificationRecipient::getId).toList();

        // One notification per transaction (2026-09-28): someone reading one on
        // another device at this moment costs only that one until tomorrow.
        int archivedCount = recordByRecord.run("notification-archive", readRecipients, id -> id, this::archiveRecipient)
                + recordByRecord.run("notification-archive", unreadRecipients, id -> id, this::archiveRecipient);

        log.info(
                "Notification cleanup archived count={} readCount={} unreadCount={}",
                archivedCount,
                readRecipients.size(),
                unreadRecipients.size());

        return archivedCount;
    }

    private boolean archiveRecipient(UUID recipientId) {
        NotificationRecipient recipient = notificationRecipientRepository.findById(recipientId).orElse(null);
        if (recipient == null) {
            return false;
        }
        recipient.archive(Instant.now());
        return true;
    }

    private NotificationRecipient getUserRecipient(UUID userId, UUID recipientId) {
        return notificationRecipientRepository.findRecipientForUser(recipientId, userId)
                .orElseThrow(() -> new NotFoundException("NotificationRecipient", recipientId));
    }
}
