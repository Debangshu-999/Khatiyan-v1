package com.khatiyan.d_modules.tenancy.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

/**
 * The sweep (user, 2026-11-27): a due dispute lapses and is not also reminded,
 * the rest are reminded when due, and one failure does not stop the others.
 */
class MoveInDisputeSchedulerTest {

    private final MoveInChecklistService service = mock(MoveInChecklistService.class);
    private final MoveInDisputeScheduler scheduler = new MoveInDisputeScheduler(service);

    @Test
    void aLapsedDisputeIsNotAlsoRemindedAndAFailureDoesNotStopTheRest() {
        UUID lapsing = UUID.randomUUID();
        UUID failing = UUID.randomUUID();
        UUID reminding = UUID.randomUUID();
        when(service.allDisputedTenancyIds()).thenReturn(List.of(lapsing, failing, reminding));
        when(service.lapseIfDue(lapsing)).thenReturn(true);
        when(service.lapseIfDue(failing)).thenThrow(new IllegalStateException("boom"));
        when(service.lapseIfDue(reminding)).thenReturn(false);
        when(service.remindIfDue(reminding)).thenReturn(true);

        int[] result = scheduler.sweep();

        assertThat(result).containsExactly(1, 1);
        verify(service, never()).remindIfDue(lapsing);
    }
}
