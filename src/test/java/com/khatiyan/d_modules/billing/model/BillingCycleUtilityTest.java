package com.khatiyan.d_modules.billing.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.tenancy.model.TenancyBillingType;

/** An electricity bill: its own one-off bill, due in 5 days, then overdue until paid (user, 2026-11-22). */
class BillingCycleUtilityTest {

    private static final LocalDate ISSUED = LocalDate.parse("2026-11-30");

    private static BillingCycle bill() {
        return BillingCycle.createUtility(UUID.randomUUID(), "BIL-TEST", UUID.randomUUID(), "Asha",
                UUID.randomUUID(), UUID.randomUUID(), TenancyBillingType.MONTHLY, ISSUED);
    }

    @Test
    void aUtilityBillIsOneOffAndDueFiveDaysAfterIssue() {
        BillingCycle bill = bill();

        assertThat(bill.isUtility()).isTrue();
        assertThat(bill.getCategory()).isEqualTo(BillingCycleCategory.ONE_OFF);
        assertThat(bill.getRentDueDate()).isEqualTo(ISSUED.plusDays(5));
        assertThat(bill.getStatus()).isEqualTo(BillingCycleStatus.UNPAID);
    }

    @Test
    void itStaysUnpaidUntilTheDueDatePasses() {
        BillingCycle bill = bill();
        bill.markOverdue(ISSUED.plusDays(5));
        assertThat(bill.getStatus()).isEqualTo(BillingCycleStatus.UNPAID);
    }

    @Test
    void itTurnsOverdueAfterTheDueDateAndStaysOverdueLongAfter() {
        BillingCycle bill = bill();
        bill.markOverdue(ISSUED.plusDays(40));
        assertThat(bill.getStatus()).isEqualTo(BillingCycleStatus.OVERDUE);
    }
}
