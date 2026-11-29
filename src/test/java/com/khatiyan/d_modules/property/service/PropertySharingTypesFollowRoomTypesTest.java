package com.khatiyan.d_modules.property.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.khatiyan.d_modules.property.model.BathroomType;
import com.khatiyan.d_modules.property.model.MealType;
import com.khatiyan.d_modules.property.model.NoticePeriod;
import com.khatiyan.d_modules.property.model.PgFor;
import com.khatiyan.d_modules.property.model.PreferredTenantType;
import com.khatiyan.d_modules.property.model.Property;
import com.khatiyan.d_modules.property.model.PropertyFacility;
import com.khatiyan.d_modules.property.model.PropertyType;
import com.khatiyan.d_modules.property.model.RoomConditioning;
import com.khatiyan.d_modules.property.model.RoomMold;
import com.khatiyan.d_modules.property.model.RoomType;
import com.khatiyan.d_modules.property.model.SharingType;
import com.khatiyan.d_modules.property.repository.PropertyRepository;
import com.khatiyan.d_modules.property.repository.RoomMoldRepository;
import com.khatiyan.d_modules.property.repository.RoomRepository;

/**
 * P3.11.a (user, 2026-11-27): the sharing types a property offers are its active
 * room types, kept in step whenever a room type changes, never a list typed in
 * separately that can drift from them.
 */
class PropertySharingTypesFollowRoomTypesTest {

    private static final UUID OWNER = UUID.randomUUID();

    private final RoomMoldRepository molds = mock(RoomMoldRepository.class);
    private final PropertyRepository properties = mock(PropertyRepository.class);
    private final PropertyAccessPolicy access = mock(PropertyAccessPolicy.class);
    private final RoomMoldService service = new RoomMoldService(molds, mock(RoomRepository.class), properties, access);
    private Property property;
    private UUID propertyId;

    @BeforeEach
    void setUp() {
        // Stale: says TRIPLE, which the property has no room type for.
        property = property(Set.of(SharingType.DOUBLE, SharingType.TRIPLE));
        propertyId = UUID.randomUUID();
        when(properties.findByIdAndActiveTrue(propertyId)).thenReturn(Optional.of(property));
    }

    @Test
    void retiringARoomTypeResyncsTheListingToTheActiveTypes() {
        RoomMold mold = RoomMold.create(propertyId, RoomType.TRIPLE, RoomConditioning.NON_AC, null, 500_000L, Set.of(), Set.of(), List.of());
        when(molds.findByIdAndPropertyId(mold.getId(), propertyId)).thenReturn(Optional.of(mold));
        when(molds.findActiveSharingTypes(propertyId)).thenReturn(List.of(RoomType.DOUBLE, RoomType.SINGLE));

        service.retire(OWNER, propertyId, mold.getId());

        assertThat(property.getAvailableSharingTypes()).containsExactlyInAnyOrder(SharingType.DOUBLE, SharingType.SINGLE);
    }

    @Test
    void restoringARoomTypeBringsItsSharingBack() {
        RoomMold mold = RoomMold.create(propertyId, RoomType.FOUR_SHARING, RoomConditioning.AC, null, 400_000L, Set.of(), Set.of(), List.of());
        mold.retire();
        when(molds.findByIdAndPropertyId(mold.getId(), propertyId)).thenReturn(Optional.of(mold));
        when(molds.findActiveSharingTypes(propertyId)).thenReturn(List.of(RoomType.DOUBLE, RoomType.FOUR_SHARING));

        service.restore(OWNER, propertyId, mold.getId());

        assertThat(property.getAvailableSharingTypes()).containsExactlyInAnyOrder(SharingType.DOUBLE, SharingType.FOUR_SHARING);
    }

    @Test
    void aPropertyWithNoActiveRoomTypeOffersNoSharing() {
        property.syncSharingTypes(Set.of());

        assertThat(property.getAvailableSharingTypes()).isEmpty();
    }

    private static Property property(Set<SharingType> sharing) {
        return Property.create(
                OWNER, "Sky Prime PG", "Plot 1", "Madhapur", "Hyderabad", "Telangana", "500046",
                new BigDecimal("17.4500000"), new BigDecimal("78.3800000"),
                PropertyType.PG, PgFor.ANYONE, PreferredTenantType.ANYONE,
                true, Set.of(MealType.BREAKFAST), true, BathroomType.COMMON,
                sharing, Set.of(PropertyFacility.WIFI), Set.of(),
                2_000_00L, 1_500_00L, 100_00L, 3, 10_000_00L, NoticePeriod.ONE_MONTH);
    }
}
