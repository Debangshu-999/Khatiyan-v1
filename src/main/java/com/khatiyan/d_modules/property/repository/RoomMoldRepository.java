package com.khatiyan.d_modules.property.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.khatiyan.d_modules.property.model.RoomConditioning;
import com.khatiyan.d_modules.property.model.RoomMold;
import com.khatiyan.d_modules.property.model.RoomType;

@Repository
public interface RoomMoldRepository extends JpaRepository<RoomMold, UUID> {

    /** The sharing of every active room type: what the property offers (P3.11.a, 2026-11-27). */
    @Query("SELECT DISTINCT mold.sharingType FROM RoomMold mold WHERE mold.propertyId = :propertyId AND mold.active = true")
    List<RoomType> findActiveSharingTypes(@Param("propertyId") UUID propertyId);

    List<RoomMold> findByPropertyIdOrderBySharingTypeAscConditioningAscBedCountAsc(UUID propertyId);

    List<RoomMold> findByPropertyIdAndActiveTrueOrderBySharingTypeAscConditioningAscBedCountAsc(UUID propertyId);

    Optional<RoomMold> findByIdAndPropertyId(UUID id, UUID propertyId);

    /** The uniqueness the shape index enforces, checked before the insert so the refusal can be read. */
    boolean existsByPropertyIdAndSharingTypeAndConditioningAndBedCount(
            UUID propertyId, RoomType sharingType, RoomConditioning conditioning, int bedCount);

    long countByPropertyIdAndActiveTrue(UUID propertyId);

    /**
     * Every photo of every type a property has, as (type id, url), each
     * type's in the order its owner arranged them.
     *
     * <p>One query however many types there are. {@code images} is a lazy
     * collection, so reading it type by type is one query for each. A retired
     * type is included: a room cut from it is still that kind of room.
     */
    @Query("select m.id, i.url from RoomMold m join m.images i where m.propertyId = :propertyId"
            + " order by m.id, index(i)")
    List<Object[]> findImageUrlsByPropertyId(@Param("propertyId") UUID propertyId);
}
