package com.khatiyan.d_modules.tenancy.repository;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.khatiyan.d_modules.tenancy.model.MoveInChecklist;

public interface MoveInChecklistRepository extends JpaRepository<MoveInChecklist, UUID> {

    /** The property's stays whose checklist dispute waits on management (2026-11-21). */
    @org.springframework.data.jpa.repository.Query("""
        SELECT checklist.tenancyId
        FROM MoveInChecklist checklist, com.khatiyan.d_modules.tenancy.model.Tenancy tenancy
        WHERE tenancy.id = checklist.tenancyId
          AND tenancy.propertyId = :propertyId
          AND tenancy.active = true
          AND checklist.tenantResponse = com.khatiyan.d_modules.tenancy.model.MoveInResponse.DISPUTED
        ORDER BY checklist.disputedAt
        """)
    java.util.List<UUID> findDisputedTenancyIds(UUID propertyId);

    /** Every open dispute, for the sweep that reminds and lapses them (2026-11-27). */
    @org.springframework.data.jpa.repository.Query("""
        SELECT checklist.tenancyId
        FROM MoveInChecklist checklist
        WHERE checklist.tenantResponse = com.khatiyan.d_modules.tenancy.model.MoveInResponse.DISPUTED
        ORDER BY checklist.disputedAt
        """)
    java.util.List<UUID> findAllDisputedTenancyIds();
}
