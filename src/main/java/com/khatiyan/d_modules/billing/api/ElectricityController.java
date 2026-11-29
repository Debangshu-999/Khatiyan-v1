package com.khatiyan.d_modules.billing.api;

import java.util.List;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.khatiyan.c_shared.identity.UserPrincipal;
import com.khatiyan.d_modules.billing.api.dto.BillingCycleResponse;
import com.khatiyan.d_modules.billing.electricity.ElectricityBillingService;
import com.khatiyan.d_modules.billing.electricity.ElectricityViews;

import lombok.RequiredArgsConstructor;

/** Electricity billing (P1.6.d, user 2026-11-22): settings, rooms, drafts, history and exits. */
@RestController
@RequestMapping("/api/v1/billing")
@RequiredArgsConstructor
public class ElectricityController {

    private final ElectricityBillingService electricity;

    @GetMapping("/properties/{propertyId}/electricity")
    public ElectricityViews.Overview overview(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID propertyId) {
        return electricity.overview(user.userId(), propertyId);
    }

    @PutMapping("/properties/{propertyId}/electricity/settings")
    public ElectricityViews.Settings updateSettings(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID propertyId,
            @RequestBody ElectricityViews.UpdateSettings request) {
        return electricity.updateSettings(user.userId(), propertyId, request);
    }

    @PostMapping("/properties/{propertyId}/electricity/preview")
    public ElectricityViews.Preview preview(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID propertyId,
            @RequestBody ElectricityViews.PreviewRequest request) {
        return electricity.preview(user.userId(), propertyId, request);
    }

    @PostMapping("/properties/{propertyId}/electricity/drafts")
    public ElectricityViews.EntryView saveDraft(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID propertyId,
            @RequestBody ElectricityViews.SaveDraft request) {
        return electricity.saveDraft(user.userId(), propertyId, request);
    }

    @DeleteMapping("/properties/{propertyId}/electricity/drafts/{entryId}")
    public ResponseEntity<Void> discardDraft(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID propertyId,
            @PathVariable UUID entryId) {
        electricity.discardDraft(user.userId(), propertyId, entryId);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/properties/{propertyId}/electricity/rooms/{roomId}/history")
    public List<ElectricityViews.EntryView> roomHistory(@AuthenticationPrincipal UserPrincipal user,
            @PathVariable UUID propertyId, @PathVariable UUID roomId) {
        return electricity.roomHistory(user.userId(), propertyId, roomId);
    }

    @GetMapping("/properties/{propertyId}/electricity/fixed-charges")
    public List<ElectricityViews.FixedChargeView> fixedHistory(@AuthenticationPrincipal UserPrincipal user,
            @PathVariable UUID propertyId) {
        return electricity.fixedHistory(user.userId(), propertyId);
    }

    @GetMapping("/tenancies/{tenancyId}/electricity")
    public ElectricityViews.ExitView forExit(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID tenancyId) {
        return electricity.forExit(user.userId(), tenancyId);
    }

    @PostMapping("/tenancies/{tenancyId}/electricity/bill-share")
    public BillingCycleResponse billShareForExit(@AuthenticationPrincipal UserPrincipal user, @PathVariable UUID tenancyId) {
        return electricity.billShareForExit(user.userId(), tenancyId);
    }
}
