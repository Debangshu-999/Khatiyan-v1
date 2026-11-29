package com.khatiyan.d_modules.billing.electricity;

import com.khatiyan.c_shared.time.AppTime;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.khatiyan.c_shared.concurrency.RecordByRecord;
import com.khatiyan.c_shared.exception.NotFoundException;
import com.khatiyan.c_shared.exception.ValidationException;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.billing.model.BillingCycle;
import com.khatiyan.d_modules.billing.repository.BillingCycleRepository;
import com.khatiyan.d_modules.billing.service.BillingAccessPolicy;
import com.khatiyan.d_modules.billing.service.BillingCycleService;
import com.khatiyan.d_modules.property.PropertyModule;
import com.khatiyan.d_modules.property.api.dto.RoomResponse;
import com.khatiyan.d_modules.tenancy.TenancyModule;
import com.khatiyan.d_modules.tenancy.api.dto.TenancyResponse;
import com.khatiyan.d_modules.tenancy.model.TenancyBillingType;
import com.khatiyan.d_modules.tenancy.model.TenancyStatus;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

/**
 * Electricity billing (P1.6.d, user 2026-11-22; spec
 * docs/superpowers/specs/2026-11-22-electricity-billing-design.md).
 *
 * <p>A property bills by each room's units or by a fixed charge, never both.
 * Units become a 24-hour draft split by nights; then every share is its own
 * one-off Electricity bill. A fixed charge is billed on its bill day.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ElectricityBillingService {

    /** The app's clock (user, 2026-11-23): India time until Spring injects the bean, settable in tests. */
    private Clock clock = AppTime.systemClock();

    @Autowired
    void setClock(Clock clock) {
        this.clock = clock;
    }


    static final ZoneId ZONE = ZoneId.of("Asia/Kolkata");
    /** Days between a room's electricity bills. */
    public static final int MIN_DAYS_BETWEEN_BILLS = 28;

    /** Stays that are living in the room now. */
    private static final Set<TenancyStatus> LIVE = EnumSet.of(TenancyStatus.ACTIVE, TenancyStatus.ON_NOTICE,
            TenancyStatus.ON_PREMATURE_NOTICE, TenancyStatus.PENDING_EXIT);
    /** Stays on their way out: End tenancy may draft their room early. */
    private static final Set<TenancyStatus> LEAVING = EnumSet.of(TenancyStatus.ON_NOTICE,
            TenancyStatus.ON_PREMATURE_NOTICE, TenancyStatus.PENDING_EXIT);
    /** Stays that ended: counted in a split (the owner absorbs their part), never billed. */
    private static final Set<TenancyStatus> ENDED = EnumSet.of(TenancyStatus.EXITED, TenancyStatus.EVICTED);
    private static final DateTimeFormatter LABEL_DATE = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);

    private final PropertyElectricitySettingsRepository settingsRepository;
    private final RoomElectricityBillRepository entries;
    private final FixedElectricityChargeRepository fixedCharges;
    private final BillingCycleRepository billingCycles;
    private final BillingCycleService billingCycleService;
    private final BillingAccessPolicy access;
    private final PropertyModule propertyModule;
    private final TenancyModule tenancyModule;
    private final RecordByRecord recordByRecord;

    // ----- Settings -----

    @Transactional(readOnly = true)
    public ElectricityViews.Settings settings(UUID actorUserId, UUID propertyId) {
        access.ensureCanViewBilling(actorUserId, propertyId);
        return settingsView(settingsFor(propertyId), LocalDate.now(clock.withZone(ZONE)));
    }

    @Transactional
    public ElectricityViews.Settings updateSettings(UUID actorUserId, UUID propertyId, ElectricityViews.UpdateSettings request) {
        access.ensureCanManageBilling(actorUserId, propertyId);
        PropertyElectricitySettings settings = settingsFor(propertyId);
        if (request.mode() != settings.getMode()
                && entries.existsByPropertyIdAndStatus(propertyId, RoomElectricityBillStatus.DRAFT)) {
            throw new ValidationException("A room has a draft. Discard it or let it go live before changing how electricity is billed");
        }
        // The start day moves until the first bill goes out, then it is locked (user, 2026-11-23, 2026-11-26).
        // A draft holds it until discarded: its period was cut from this day.
        if (request.mode() == ElectricityMode.UNITS && settings.getMode() == ElectricityMode.UNITS
                && request.startsOn() != null && !request.startsOn().equals(settings.getEnabledOn())) {
            if (startLocked(settings)) {
                throw new ValidationException("Bills have gone out from this start date, so it can't change");
            }
            if (entries.existsByPropertyIdAndPeriodStartGreaterThanEqualAndStatus(
                    propertyId, settings.getEnabledOn(), RoomElectricityBillStatus.DRAFT)) {
                throw new ValidationException("A room has a draft from this start date. Discard it before changing the date");
            }
        }
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        settings.apply(request.mode(), request.fixedAmountPaise(), request.fixedBillDay(), request.startsOn(), today);
        PropertyElectricitySettings saved = settingsRepository.save(settings);
        log.info("Electricity settings changed propertyId={} mode={} actorUserId={}", propertyId, saved.getMode(), actorUserId);
        return settingsView(saved, today);
    }

    // ----- Per-room units -----

    @Transactional(readOnly = true)
    public ElectricityViews.Overview overview(UUID actorUserId, UUID propertyId) {
        access.ensureCanViewBilling(actorUserId, propertyId);
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        PropertyElectricitySettings settings = settingsFor(propertyId);
        List<RoomResponse> rooms = propertyModule.listActiveRoomsForProperty(propertyId).stream()
                .sorted(Comparator.comparing(RoomResponse::roomNumber, Comparator.nullsLast(String::compareTo)))
                .toList();
        List<RoomElectricityBill> all = entries.findByProperty(propertyId,
                List.of(RoomElectricityBillStatus.DRAFT, RoomElectricityBillStatus.ISSUED));
        Map<UUID, RoomElectricityBill> lastIssued = new HashMap<>();
        Map<UUID, RoomElectricityBill> drafts = new HashMap<>();
        for (RoomElectricityBill entry : all) {
            if (entry.isDraft()) {
                drafts.putIfAbsent(entry.getRoomId(), entry);
            } else {
                lastIssued.putIfAbsent(entry.getRoomId(), entry);
            }
        }
        Map<UUID, Long> monthlyByRoom = tenancyModule.findActiveByPropertyId(propertyId).stream()
                .filter(tenancy -> LIVE.contains(tenancy.status()))
                .filter(tenancy -> tenancy.billingType() != TenancyBillingType.DAILY)
                .collect(Collectors.groupingBy(TenancyResponse::roomId, Collectors.counting()));
        Map<UUID, String> codes = referenceCodes(all);
        Map<UUID, String> roomNumbers = rooms.stream().collect(Collectors.toMap(RoomResponse::id, RoomResponse::roomNumber));

        List<ElectricityViews.RoomView> views = rooms.stream().map(room -> {
            RoomElectricityBill issued = lastIssued.get(room.id());
            LocalDate periodStart = periodStart(settings, issued);
            LocalDate canBillFrom = canBillFrom(issued, periodStart);
            boolean canBill = settings.getMode() == ElectricityMode.UNITS
                    && !drafts.containsKey(room.id())
                    && periodStart != null
                    && !today.isBefore(canBillFrom)
                    && today.isAfter(periodStart);
            return new ElectricityViews.RoomView(room.id(), room.roomNumber(), room.floor(),
                    monthlyByRoom.getOrDefault(room.id(), 0L).intValue(), periodStart, canBillFrom, canBill,
                    issued == null ? null : entryView(issued, roomNumbers, codes),
                    drafts.containsKey(room.id()) ? entryView(drafts.get(room.id()), roomNumbers, codes) : null);
        }).toList();
        return new ElectricityViews.Overview(settingsView(settings, today), views);
    }

    @Transactional(readOnly = true)
    public ElectricityViews.Preview preview(UUID actorUserId, UUID propertyId, ElectricityViews.PreviewRequest request) {
        access.ensureCanManageBilling(actorUserId, propertyId);
        RoomResponse room = propertyModule.getActiveRoom(propertyId, request.roomId());
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        RoomElectricityBill draft = draftOf(propertyId, room.id());
        LocalDate periodStart = draft != null ? draft.getPeriodStart() : periodStart(settingsFor(propertyId), lastIssuedOf(room.id()));
        LocalDate periodEnd = draft != null ? draft.getPeriodEnd() : today;
        if (periodStart == null) {
            throw new ValidationException("Turn on per-room electricity billing first");
        }
        long ratePaise = request.ratePaise() == null ? 0 : request.ratePaise();
        long total = RoomElectricityBill.totalOf(request.units(), ratePaise);
        List<ElectricitySplit.Share> shares = ElectricitySplit.split(total, staysIn(propertyId, room.id()), periodStart, periodEnd);
        return new ElectricityViews.Preview(periodStart, periodEnd, total,
                shares.stream().map(share -> new ElectricityViews.ShareView(share.tenancyId(), share.tenantName(),
                        share.nights(), share.amountPaise(), null)).toList());
    }

    /** Saves the room's units as a draft, or edits its draft. Goes live 24 hours after it was first saved. */
    @Transactional
    public ElectricityViews.EntryView saveDraft(UUID actorUserId, UUID propertyId, ElectricityViews.SaveDraft request) {
        access.ensureCanManageBilling(actorUserId, propertyId);
        PropertyElectricitySettings settings = settingsFor(propertyId);
        if (settings.getMode() != ElectricityMode.UNITS) {
            throw new ValidationException("Per-room electricity billing is off for this property");
        }
        RoomResponse room = propertyModule.getActiveRoom(propertyId, request.roomId());
        long ratePaise = request.ratePaise() == null ? 0 : request.ratePaise();
        RoomElectricityBill draft = draftOf(propertyId, room.id());
        if (draft != null) {
            long total = RoomElectricityBill.totalOf(request.units(), ratePaise);
            draft.edit(request.units(), ratePaise, request.photoUrls(),
                    ElectricitySplit.split(total, staysIn(propertyId, room.id()), draft.getPeriodStart(), draft.getPeriodEnd()));
            RoomElectricityBill saved = entries.save(draft);
            log.info("Electricity draft edited id={} roomId={} totalPaise={}", saved.getId(), room.id(), saved.getTotalPaise());
            return entryView(saved, Map.of(room.id(), room.roomNumber()), Map.of());
        }

        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        RoomElectricityBill issued = lastIssuedOf(room.id());
        LocalDate periodStart = periodStart(settings, issued);
        if (periodStart != null && periodStart.isAfter(today)) {
            throw new ValidationException("Electricity billing starts from " + periodStart.format(LABEL_DATE));
        }
        if (periodStart == null || !today.isAfter(periodStart)) {
            throw new ValidationException("Units can be entered from tomorrow, after a night in the period");
        }
        boolean early = request.exitTenancyId() != null;
        if (early) {
            requireLeaverIn(request.exitTenancyId(), propertyId, room.id());
        } else if (today.isBefore(canBillFrom(issued, periodStart))) {
            throw new ValidationException("This room can be billed again from "
                    + canBillFrom(issued, periodStart).format(LABEL_DATE));
        }
        long total = RoomElectricityBill.totalOf(request.units(), ratePaise);
        List<ElectricitySplit.Share> shares = ElectricitySplit.split(total, staysIn(propertyId, room.id()), periodStart, today);
        RoomElectricityBill saved = entries.save(RoomElectricityBill.draft(propertyId, room.id(), periodStart, today,
                request.units(), ratePaise, request.photoUrls(), shares, early, actorUserId, Instant.now(clock)));
        log.info("Electricity drafted id={} propertyId={} roomId={} totalPaise={} shares={} early={}",
                saved.getId(), propertyId, room.id(), saved.getTotalPaise(), shares.size(), early);
        return entryView(saved, Map.of(room.id(), room.roomNumber()), Map.of());
    }

    @Transactional
    public void discardDraft(UUID actorUserId, UUID propertyId, UUID entryId) {
        access.ensureCanManageBilling(actorUserId, propertyId);
        RoomElectricityBill draft = entryOf(propertyId, entryId);
        if (draft.getShares().stream().anyMatch(RoomElectricityShare::isBilled)) {
            throw new ValidationException("A leaving tenant's share is already billed from this draft, so it can only go live");
        }
        draft.discard();
        entries.save(draft);
        log.info("Electricity draft discarded id={} actorUserId={}", entryId, actorUserId);
    }

    /** Every entry of one room, newest first: period, units, rate, total, photos and each share. */
    @Transactional(readOnly = true)
    public List<ElectricityViews.EntryView> roomHistory(UUID actorUserId, UUID propertyId, UUID roomId) {
        access.ensureCanViewBilling(actorUserId, propertyId);
        RoomResponse room = propertyModule.findRoomForDisplay(propertyId, roomId)
                .orElseThrow(() -> new NotFoundException("Room", roomId));
        List<RoomElectricityBill> list = entries.findByRoom(room.id(), List.of(RoomElectricityBillStatus.ISSUED));
        Map<UUID, String> codes = referenceCodes(list);
        Map<UUID, String> names = liveNames(list);
        return list.stream().map(entry -> entryView(entry, Map.of(room.id(), room.roomNumber()), codes, names)).toList();
    }

    /** Bills every draft whose 24 hours are up. Called hourly. */
    public int issueDue(Instant now) {
        List<UUID> due = entries.findDueDraftIds(now);
        return recordByRecord.run("electricity-issue", due, id -> id, id -> issueOne(id, now));
    }

    private boolean issueOne(UUID entryId, Instant now) {
        RoomElectricityBill entry = entries.findById(entryId).orElse(null);
        if (entry == null || !entry.isDraft() || entry.getGoesLiveAt().isAfter(now)) {
            return false;
        }
        Map<UUID, TenancyResponse> stays = tenancyModule.findByIds(
                entry.getShares().stream().map(RoomElectricityShare::getTenancyId).toList());
        String roomNumber = propertyModule.findRoomForDisplay(entry.getPropertyId(), entry.getRoomId())
                .map(RoomResponse::roomNumber).orElse("");
        LocalDate today = LocalDate.ofInstant(now, ZONE);
        for (RoomElectricityShare share : entry.getShares()) {
            if (share.isBilled()) {
                continue;
            }
            TenancyResponse stay = stays.get(share.getTenancyId());
            // A stay that ended before its share was billed: the owner absorbs it (spec, Exits).
            if (stay == null || !LIVE.contains(stay.status()) || share.getAmountPaise() <= 0) {
                continue;
            }
            share.billedAs(billShare(entry, share, roomNumber, today).id());
        }
        entry.markIssued(now);
        entries.save(entry);
        log.info("Electricity issued id={} roomId={} shares={}", entry.getId(), entry.getRoomId(), entry.getShares().size());
        return true;
    }

    // ----- Exits -----

    /** This stay's electricity, for the End tenancy screen. */
    @Transactional(readOnly = true)
    public ElectricityViews.ExitView forExit(UUID actorUserId, UUID tenancyId) {
        TenancyResponse stay = tenancyModule.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        access.ensureCanViewBilling(actorUserId, stay.propertyId());
        PropertyElectricitySettings settings = settingsFor(stay.propertyId());
        String roomNumber = propertyModule.findRoomForDisplay(stay.propertyId(), stay.roomId())
                .map(RoomResponse::roomNumber).orElse("");
        if (settings.getMode() != ElectricityMode.UNITS || stay.billingType() == TenancyBillingType.DAILY) {
            return new ElectricityViews.ExitView(settings.getMode(), stay.roomId(), roomNumber, null, false, false, null);
        }
        RoomElectricityBill draft = draftOf(stay.propertyId(), stay.roomId());
        RoomElectricityShare share = draft == null ? null : draft.getShares().stream()
                .filter(candidate -> candidate.getTenancyId().equals(tenancyId)).findFirst().orElse(null);
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        LocalDate periodStart = draft != null ? draft.getPeriodStart() : periodStart(settings, lastIssuedOf(stay.roomId()));
        boolean canDraft = draft == null && LIVE.contains(stay.status())
                && periodStart != null && today.isAfter(periodStart)
                && ElectricitySplit.nights(stayOf(stay), periodStart, today) > 0;
        ElectricityViews.ShareView shareView = share == null || share.isBilled() ? null
                : new ElectricityViews.ShareView(share.getTenancyId(), share.getTenantName(), share.getNights(),
                        share.getAmountPaise(), null);
        return new ElectricityViews.ExitView(settings.getMode(), stay.roomId(), roomNumber, shareView,
                share != null && share.isBilled(), canDraft, periodStart);
    }

    /**
     * Bills a leaving stay's share of a draft now, so End tenancy shows it among
     * the unpaid dues (to take from the deposit or settle there). The rest of the
     * draft goes live as usual and skips this share.
     */
    @Transactional
    public BillingCycleResponse billShareForExit(UUID actorUserId, UUID tenancyId) {
        TenancyResponse stay = tenancyModule.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        access.ensureCanManageBilling(actorUserId, stay.propertyId());
        RoomElectricityBill draft = entries.findDraftsWithTenancy(tenancyId).stream().findFirst()
                .orElseThrow(() -> new ValidationException("No electricity is drafted for this stay"));
        RoomElectricityShare share = draft.getShares().stream()
                .filter(candidate -> candidate.getTenancyId().equals(tenancyId)).findFirst()
                .orElseThrow(() -> new ValidationException("No electricity is drafted for this stay"));
        if (share.isBilled()) {
            throw new ValidationException("This share is already billed");
        }
        String roomNumber = propertyModule.findRoomForDisplay(draft.getPropertyId(), draft.getRoomId())
                .map(RoomResponse::roomNumber).orElse("");
        BillingCycleResponse bill = billShare(draft, share, roomNumber, LocalDate.now(clock.withZone(ZONE)));
        share.billedAs(bill.id());
        entries.save(draft);
        log.info("Electricity share billed for exit entryId={} tenancyId={} billId={}", draft.getId(), tenancyId, bill.id());
        return bill;
    }

    // ----- Fixed charge -----

    /** Bills every fixed-charge property whose bill day has come this month. Called daily. */
    public int runFixedCharges(LocalDate today) {
        List<UUID> properties = settingsRepository.findByMode(ElectricityMode.FIXED).stream()
                .map(PropertyElectricitySettings::getPropertyId).toList();
        return recordByRecord.run("electricity-fixed", properties, id -> id, id -> runFixed(id, today));
    }

    private boolean runFixed(UUID propertyId, LocalDate today) {
        PropertyElectricitySettings settings = settingsRepository.findById(propertyId).orElse(null);
        if (settings == null || settings.getMode() != ElectricityMode.FIXED || settings.getFixedBillDay() == null) {
            return false;
        }
        LocalDate billDay = today.withDayOfMonth(settings.getFixedBillDay());
        LocalDate periodStart = settings.fixedPeriodStart();
        if (today.isBefore(billDay) || periodStart == null || !billDay.isAfter(periodStart)) {
            return false;
        }
        // A full period is the month before the bill day; a stay pays for its nights in it.
        int periodNights = (int) ChronoUnit.DAYS.between(billDay.minusMonths(1), billDay);
        String label = "Electricity · fixed charge · " + periodStart.format(LABEL_DATE) + " to " + billDay.format(LABEL_DATE);
        int billed = 0;
        for (TenancyResponse stay : tenancyModule.findActiveByPropertyId(propertyId)) {
            if (!LIVE.contains(stay.status()) || stay.billingType() == TenancyBillingType.DAILY
                    || fixedCharges.existsByTenancyIdAndPeriodEnd(stay.id(), billDay)) {
                continue;
            }
            int nights = ElectricitySplit.nights(stayOf(stay), periodStart, billDay);
            long amount = ElectricitySplit.fixedShare(settings.getFixedAmountPaise(), nights, periodNights);
            if (amount <= 0) {
                continue;
            }
            BillingCycleResponse bill = billingCycleService.createUtilityBill(stay.id(), label, amount, null, today);
            fixedCharges.save(FixedElectricityCharge.of(propertyId, stay.id(), periodStart, billDay, nights, amount, bill.id()));
            billed++;
        }
        settings.fixedRanOn(billDay);
        settingsRepository.save(settings);
        log.info("Electricity fixed charge run propertyId={} billDay={} billed={}", propertyId, billDay, billed);
        return true;
    }

    @Transactional(readOnly = true)
    public List<ElectricityViews.FixedChargeView> fixedHistory(UUID actorUserId, UUID propertyId) {
        access.ensureCanViewBilling(actorUserId, propertyId);
        List<FixedElectricityCharge> charges = fixedCharges.findTop60ByPropertyIdOrderByPeriodEndDescCreatedAtDesc(propertyId);
        Map<UUID, String> codes = billingCycles.findAllById(charges.stream().map(FixedElectricityCharge::getBillingCycleId).toList())
                .stream().collect(Collectors.toMap(BillingCycle::getId, BillingCycle::getReferenceCode));
        Map<UUID, TenancyResponse> stays = tenancyModule.findByIds(charges.stream().map(FixedElectricityCharge::getTenancyId).toList());
        return charges.stream().map(charge -> new ElectricityViews.FixedChargeView(charge.getTenancyId(),
                stays.containsKey(charge.getTenancyId()) ? stays.get(charge.getTenancyId()).tenantName() : "",
                charge.getPeriodStart(), charge.getPeriodEnd(), charge.getNights(), charge.getAmountPaise(),
                codes.get(charge.getBillingCycleId()))).toList();
    }

    // ----- Helpers -----

    private BillingCycleResponse billShare(RoomElectricityBill entry, RoomElectricityShare share, String roomNumber, LocalDate today) {
        String label = "Electricity · Room " + roomNumber + " · " + entry.getPeriodStart().format(LABEL_DATE) + " to "
                + entry.getPeriodEnd().format(LABEL_DATE) + " · " + share.getNights() + " of "
                + entry.getShares().stream().mapToInt(RoomElectricityShare::getNights).sum() + " nights · "
                + entry.getUnits().stripTrailingZeros().toPlainString() + " units";
        return billingCycleService.createUtilityBill(share.getTenancyId(), label, share.getAmountPaise(), entry.getCreatedBy(), today);
    }

    /** Monthly stays in the room that overlap the period: live ones, and ended ones (counted, never billed). */
    private List<ElectricitySplit.Stay> staysIn(UUID propertyId, UUID roomId) {
        List<TenancyResponse> candidates = new ArrayList<>(tenancyModule.findActiveByPropertyId(propertyId));
        candidates.addAll(tenancyModule.findInactiveEndedOnOrAfter(propertyId, LocalDate.now(clock.withZone(ZONE)).minusDays(400)));
        List<TenancyResponse> inRoom = candidates.stream()
                .filter(stay -> roomId.equals(stay.roomId()))
                .filter(stay -> stay.billingType() != TenancyBillingType.DAILY)
                .filter(stay -> LIVE.contains(stay.status()) || ENDED.contains(stay.status()))
                .sorted(Comparator.comparing(TenancyResponse::startDate).thenComparing(TenancyResponse::id))
                .toList();
        // The lists above carry no account names: one batched lookup fills them (user, 2026-11-26: shares read "Tenant").
        Map<UUID, TenancyResponse> named = tenancyModule.findByIds(inRoom.stream().map(TenancyResponse::id).toList());
        return inRoom.stream().map(stay -> named.getOrDefault(stay.id(), stay)).map(ElectricityBillingService::stayOf).toList();
    }

    /** Each share's tenant as named now, for shares saved with the "Tenant" placeholder. One batched lookup. */
    private Map<UUID, String> liveNames(List<RoomElectricityBill> list) {
        List<UUID> ids = list.stream().flatMap(entry -> entry.getShares().stream())
                .map(RoomElectricityShare::getTenancyId).distinct().toList();
        Map<UUID, String> names = new HashMap<>();
        tenancyModule.findByIds(ids).forEach((id, stay) -> {
            if (stay.tenantName() != null && !stay.tenantName().isBlank()) {
                names.put(id, stay.tenantName());
            }
        });
        return names;
    }

    private static ElectricitySplit.Stay stayOf(TenancyResponse stay) {
        LocalDate end = ENDED.contains(stay.status()) ? stay.endDate() : null;
        return new ElectricitySplit.Stay(stay.id(), stay.tenantName() == null ? "Tenant" : stay.tenantName(), stay.startDate(), end);
    }

    private void requireLeaverIn(UUID tenancyId, UUID propertyId, UUID roomId) {
        TenancyResponse stay = tenancyModule.findById(tenancyId).orElseThrow(() -> new NotFoundException("Tenancy", tenancyId));
        if (!propertyId.equals(stay.propertyId()) || !roomId.equals(stay.roomId()) || !LIVE.contains(stay.status())) {
            throw new ValidationException("This room can be drafted early only for a tenant leaving it");
        }
    }

    private PropertyElectricitySettings settingsFor(UUID propertyId) {
        return settingsRepository.findById(propertyId).orElseGet(() -> PropertyElectricitySettings.off(propertyId));
    }

    private RoomElectricityBill draftOf(UUID propertyId, UUID roomId) {
        return entries.findByRoom(roomId, List.of(RoomElectricityBillStatus.DRAFT)).stream()
                .filter(entry -> entry.getPropertyId().equals(propertyId)).findFirst().orElse(null);
    }

    private RoomElectricityBill lastIssuedOf(UUID roomId) {
        return entries.findByRoom(roomId, List.of(RoomElectricityBillStatus.ISSUED)).stream().findFirst().orElse(null);
    }

    private RoomElectricityBill entryOf(UUID propertyId, UUID entryId) {
        RoomElectricityBill entry = entries.findById(entryId).orElseThrow(() -> new NotFoundException("Electricity entry", entryId));
        if (!entry.getPropertyId().equals(propertyId)) {
            throw new NotFoundException("Electricity entry", entryId);
        }
        return entry;
    }

    /** A room's period starts at its last bill, or the day per-room billing was turned on (the later). */
    private static LocalDate periodStart(PropertyElectricitySettings settings, RoomElectricityBill lastIssued) {
        LocalDate enabled = settings.getMode() == ElectricityMode.UNITS ? settings.getEnabledOn() : null;
        if (lastIssued == null) {
            return enabled;
        }
        if (enabled == null) {
            return lastIssued.getPeriodEnd();
        }
        return lastIssued.getPeriodEnd().isAfter(enabled) ? lastIssued.getPeriodEnd() : enabled;
    }

    private static LocalDate canBillFrom(RoomElectricityBill lastIssued, LocalDate periodStart) {
        if (lastIssued == null) {
            return periodStart == null ? null : periodStart.plusDays(1);
        }
        LocalDate gap = lastIssued.getPeriodEnd().plusDays(MIN_DAYS_BETWEEN_BILLS);
        return periodStart != null && periodStart.plusDays(1).isAfter(gap) ? periodStart.plusDays(1) : gap;
    }

    private ElectricityViews.Settings settingsView(PropertyElectricitySettings settings, LocalDate today) {
        LocalDate next = null;
        if (settings.getMode() == ElectricityMode.FIXED && settings.getFixedBillDay() != null) {
            LocalDate thisMonth = today.withDayOfMonth(settings.getFixedBillDay());
            boolean ranThisMonth = settings.getLastFixedRunOn() != null && !settings.getLastFixedRunOn().isBefore(thisMonth);
            next = today.isAfter(thisMonth) || ranThisMonth ? thisMonth.plusMonths(1) : thisMonth;
        }
        boolean drafts = settings.getMode() == ElectricityMode.UNITS
                && entries.existsByPropertyIdAndStatus(settings.getPropertyId(), RoomElectricityBillStatus.DRAFT);
        return new ElectricityViews.Settings(settings.getPropertyId(), settings.getMode(), settings.getEnabledOn(),
                settings.getFixedAmountPaise(), settings.getFixedBillDay(), next, drafts, startLocked(settings),
                settings.getVersion());
    }

    /** Per room's start day is locked once a bill has gone out from it (user, 2026-11-26). */
    private boolean startLocked(PropertyElectricitySettings settings) {
        return settings.getMode() == ElectricityMode.UNITS && settings.getEnabledOn() != null
                && entries.existsByPropertyIdAndPeriodStartGreaterThanEqualAndStatus(
                        settings.getPropertyId(), settings.getEnabledOn(), RoomElectricityBillStatus.ISSUED);
    }

    private Map<UUID, String> referenceCodes(Collection<RoomElectricityBill> list) {
        List<UUID> ids = list.stream().flatMap(entry -> entry.getShares().stream())
                .map(RoomElectricityShare::getBillingCycleId).filter(Objects::nonNull).toList();
        if (ids.isEmpty()) {
            return Map.of();
        }
        return billingCycles.findAllById(ids).stream().collect(Collectors.toMap(BillingCycle::getId, BillingCycle::getReferenceCode));
    }

    private static ElectricityViews.EntryView entryView(RoomElectricityBill entry, Map<UUID, String> roomNumbers, Map<UUID, String> codes) {
        return entryView(entry, roomNumbers, codes, Map.of());
    }

    private static ElectricityViews.EntryView entryView(RoomElectricityBill entry, Map<UUID, String> roomNumbers, Map<UUID, String> codes,
            Map<UUID, String> names) {
        return new ElectricityViews.EntryView(entry.getId(), entry.getRoomId(), roomNumbers.getOrDefault(entry.getRoomId(), ""),
                entry.getPeriodStart(), entry.getPeriodEnd(), entry.getUnits(), entry.getRatePaise(), entry.getTotalPaise(),
                List.copyOf(entry.getPhotoUrls()), entry.getStatus(), entry.getGoesLiveAt(), entry.getIssuedAt(),
                entry.isEarlyForExit(),
                entry.getShares().stream().map(share -> new ElectricityViews.ShareView(share.getTenancyId(),
                        names.getOrDefault(share.getTenancyId(), share.getTenantName()), share.getNights(), share.getAmountPaise(),
                        share.getBillingCycleId() == null ? null : codes.get(share.getBillingCycleId()))).toList(),
                entry.getVersion());
    }
}
