package com.khatiyan.d_modules.billing.electricity;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface RoomElectricityBillRepository extends JpaRepository<RoomElectricityBill, UUID> {

    /** A property's entries in these states, newest period first: one read for the rooms overview. */
    @Query("""
            SELECT DISTINCT b FROM RoomElectricityBill b LEFT JOIN FETCH b.shares
            WHERE b.propertyId = :propertyId AND b.status IN :statuses
            ORDER BY b.periodEnd DESC
            """)
    List<RoomElectricityBill> findByProperty(@Param("propertyId") UUID propertyId,
            @Param("statuses") Collection<RoomElectricityBillStatus> statuses);

    /** A room's entries in these states, newest period first. */
    @Query("""
            SELECT DISTINCT b FROM RoomElectricityBill b LEFT JOIN FETCH b.shares
            WHERE b.roomId = :roomId AND b.status IN :statuses
            ORDER BY b.periodEnd DESC
            """)
    List<RoomElectricityBill> findByRoom(@Param("roomId") UUID roomId,
            @Param("statuses") Collection<RoomElectricityBillStatus> statuses);

    boolean existsByPropertyIdAndStatus(UUID propertyId, RoomElectricityBillStatus status);

    /**
     * Any room in this state from this start day on. ISSUED locks the start day for good,
     * DRAFT holds it until the draft is discarded (user, 2026-11-26).
     */
    boolean existsByPropertyIdAndPeriodStartGreaterThanEqualAndStatus(UUID propertyId, java.time.LocalDate periodStart,
            RoomElectricityBillStatus status);

    @Query("""
            SELECT b.id FROM RoomElectricityBill b
            WHERE b.status = com.khatiyan.d_modules.billing.electricity.RoomElectricityBillStatus.DRAFT
              AND b.goesLiveAt <= :now
            """)
    List<UUID> findDueDraftIds(@Param("now") Instant now);

    /** Drafts holding a share for this stay: an exit bills that share at once. */
    @Query("""
            SELECT DISTINCT b FROM RoomElectricityBill b JOIN b.shares s
            WHERE b.status = com.khatiyan.d_modules.billing.electricity.RoomElectricityBillStatus.DRAFT
              AND s.tenancyId = :tenancyId
            """)
    List<RoomElectricityBill> findDraftsWithTenancy(@Param("tenancyId") UUID tenancyId);
}
