package com.khatiyan.d_modules.billing.electricity;

import com.khatiyan.c_shared.time.AppTime;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;

/** Bills electricity drafts whose 24 hours are up, and fixed charges on their bill day (user, 2026-11-22). */
@Slf4j
@Component
@RequiredArgsConstructor
public class ElectricityScheduler {

    /** The app's clock (user, 2026-11-23): India time until Spring injects the bean, settable in tests. */
    private Clock clock = AppTime.systemClock();

    @Autowired
    void setClock(Clock clock) {
        this.clock = clock;
    }


    private final ElectricityBillingService electricity;

    @Scheduled(cron = "${app.billing.electricity-issue-cron:0 5 * * * *}", zone = "Asia/Kolkata")
    @SchedulerLock(name = "billing-electricityIssue", lockAtMostFor = "PT10M", lockAtLeastFor = "PT15S")
    public void issueDueDrafts() {
        int issued = electricity.issueDue(Instant.now(clock));
        if (issued > 0) {
            log.info("Electricity drafts issued count={}", issued);
        }
    }

    // After the overdue marker (00:20s) so a bill issued today is never marked the same night.
    @Scheduled(cron = "${app.billing.electricity-fixed-cron:0 40 0 * * *}", zone = "Asia/Kolkata")
    @SchedulerLock(name = "billing-electricityFixed", lockAtMostFor = "PT10M", lockAtLeastFor = "PT15S")
    public void runFixedCharges() {
        int ran = electricity.runFixedCharges(LocalDate.now(clock.withZone(ElectricityBillingService.ZONE)));
        if (ran > 0) {
            log.info("Electricity fixed charges ran for properties count={}", ran);
        }
    }
}
