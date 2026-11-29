package com.khatiyan.d_modules.tenancy.service;

import java.util.List;
import java.util.UUID;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;

import lombok.extern.slf4j.Slf4j;

/**
 * Sweeps open move-in checklist disputes every 15 minutes, and once on startup
 * (user, 2026-11-27): a dispute 48 hours old confirms itself with the tenant's
 * version, and one still open reminds management every 8 hours. Each checklist
 * runs in its own transaction, so one bad row cannot stop the rest.
 */
@Slf4j
@Component
public class MoveInDisputeScheduler {

    private final MoveInChecklistService checklists;

    public MoveInDisputeScheduler(MoveInChecklistService checklists) {
        this.checklists = checklists;
    }

    @EventListener(ApplicationReadyEvent.class)
    @SchedulerLock(name = "tenancy-moveInDisputes-startupCatchUp", lockAtMostFor = "PT10M", lockAtLeastFor = "PT15S")
    public void sweepOnStartup() {
        sweep();
    }

    @Scheduled(cron = "${app.tenancy.move-in-dispute-cron:0 */15 * * * *}", zone = "Asia/Kolkata")
    @SchedulerLock(name = "tenancy-moveInDisputes", lockAtMostFor = "PT10M", lockAtLeastFor = "PT15S")
    public void sweepScheduled() {
        sweep();
    }

    /** Lapses what is due, reminds the rest. Returns {lapsed, reminded}. */
    public int[] sweep() {
        List<UUID> open = checklists.allDisputedTenancyIds();
        int lapsed = 0;
        int reminded = 0;
        int failed = 0;
        for (UUID tenancyId : open) {
            try {
                if (checklists.lapseIfDue(tenancyId)) {
                    lapsed = lapsed + 1;
                } else if (checklists.remindIfDue(tenancyId)) {
                    reminded = reminded + 1;
                }
            } catch (RuntimeException exception) {
                failed = failed + 1;
                log.error("Move-in dispute sweep failed tenancyId={}", tenancyId, exception);
            }
        }
        if (!open.isEmpty()) {
            log.info("Move-in dispute sweep open={} lapsed={} reminded={} failed={}", open.size(), lapsed, reminded, failed);
        }
        return new int[] { lapsed, reminded };
    }
}
