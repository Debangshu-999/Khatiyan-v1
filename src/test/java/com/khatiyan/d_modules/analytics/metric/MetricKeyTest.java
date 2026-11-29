package com.khatiyan.d_modules.analytics.metric;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;

import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.property.model.ManagerAccessLevel;
import com.khatiyan.d_modules.property.model.ManagerResource;

class MetricKeyTest {

    private static Map<ManagerResource, ManagerAccessLevel> levels(ManagerResource... viewable) {
        Map<ManagerResource, ManagerAccessLevel> levels = new EnumMap<>(ManagerResource.class);
        for (ManagerResource resource : ManagerResource.values()) {
            levels.put(resource, ManagerAccessLevel.NONE);
        }
        for (ManagerResource resource : viewable) {
            levels.put(resource, ManagerAccessLevel.VIEW);
        }
        return levels;
    }

    @Test
    void keysAreUniqueAndNamedAfterTheirDivision() {
        assertThat(Arrays.stream(MetricKey.values()).map(MetricKey::key)).doesNotHaveDuplicates();
        for (MetricKey key : MetricKey.values()) {
            assertThat(key.key()).startsWith(key.division().name().toLowerCase() + ".");
        }
    }

    @Test
    void anOwnerSeesEveryMetricOfTheDivision() {
        assertThat(MetricKey.visibleIn(AnalyticsDivision.BILLING, true, levels()))
                .contains(MetricKey.BILLING_DUES, MetricKey.BILLING_UPI_CLAIMS_PENDING);
    }

    // A Dashboard permission per division (user, 2026-11-27): an owner can show
    // concern analytics and hide billing, whatever the manager may do in Billing.
    @Test
    void aManagerWithTheBillingDashboardSeesBillingButNeverTheOwnerOnlyClaims() {
        var visible = MetricKey.visibleIn(AnalyticsDivision.BILLING, false, levels(ManagerResource.DASHBOARD_BILLING));
        assertThat(visible).contains(MetricKey.BILLING_DUES, MetricKey.BILLING_COLLECTION_RATE);
        assertThat(visible).doesNotContain(MetricKey.BILLING_UPI_CLAIMS_PENDING);
    }

    @Test
    void workingInBillingDoesNotShowItsDashboard() {
        assertThat(MetricKey.visibleIn(AnalyticsDivision.BILLING, false, levels(ManagerResource.BILLING_CYCLES))).isEmpty();
    }

    @Test
    void aFinanceDashboardGrantShowsTheWholeDivision() {
        assertThat(MetricKey.visibleIn(AnalyticsDivision.FINANCE, false, levels(ManagerResource.DASHBOARD_FINANCE)))
                .contains(MetricKey.FINANCE_DEPOSITS, MetricKey.FINANCE_INCOME_VS_EXPENSES, MetricKey.FINANCE_PER_BED, MetricKey.FINANCE_TOP_PAYEES);
    }

    @Test
    void concernAnalyticsCanBeShownWhileBillingStaysHidden() {
        var levels = levels(ManagerResource.DASHBOARD_CONCERNS);
        assertThat(MetricKey.visibleIn(AnalyticsDivision.BILLING, false, levels)).isEmpty();
        assertThat(MetricKey.visibleIn(AnalyticsDivision.CONCERNS, false, levels)).isNotEmpty();
    }
}
