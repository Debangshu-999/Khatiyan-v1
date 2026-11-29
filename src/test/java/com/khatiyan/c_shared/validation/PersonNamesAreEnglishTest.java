package com.khatiyan.c_shared.validation;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

/**
 * Every request that saves a person's name carries {@link EnglishName} (user,
 * 2026-11-25). The table is the list: a new name field joins it.
 */
class PersonNamesAreEnglishTest {

    private record NameField(Class<?> type, String component) {}

    private static final List<NameField> NAME_FIELDS = List.of(
            new NameField(com.khatiyan.a_auth.api.dto.RegisterOwnerRequest.class, "fullName"),
            new NameField(com.khatiyan.a_auth.api.dto.RegisterUserRequest.class, "fullName"),
            new NameField(com.khatiyan.a_auth.api.dto.SetPinRequest.class, "fullName"),
            new NameField(com.khatiyan.a_auth.api.dto.UpdateUserProfileRequest.class, "fullName"),
            new NameField(com.khatiyan.a_auth.firebase.dto.FirebaseRegisterRequest.class, "fullName"),
            new NameField(com.khatiyan.d_modules.booking.api.dto.CreateBookingRequest.class, "name"),
            new NameField(com.khatiyan.d_modules.compliance.api.dto.OnboardExistingTenantRequest.class, "tenantName"),
            new NameField(com.khatiyan.d_modules.compliance.api.dto.OnboardTenancyWithAgreementRequest.class, "tenantName"),
            new NameField(com.khatiyan.d_modules.lead.api.dto.CreateExternalBookingRequest.class, "name"),
            new NameField(com.khatiyan.d_modules.lead.api.dto.RecordExternalVisitRequest.class, "name"),
            new NameField(com.khatiyan.d_modules.property.api.dto.AddPropertyManagerRequest.class, "fullName"),
            new NameField(com.khatiyan.d_modules.staff.api.dto.CreateStaffMemberRequest.class, "fullName"),
            new NameField(com.khatiyan.d_modules.staff.api.dto.UpdateStaffMemberRequest.class, "fullName"),
            new NameField(com.khatiyan.d_modules.tenancy.api.dto.CreateDailyStayRequest.class, "guestName"));

    @Test
    void everyNameFieldAsksForEnglishLetters() throws NoSuchFieldException {
        for (NameField field : NAME_FIELDS) {
            // A record component's annotation lands on its private field, which Bean Validation reads.
            assertThat(field.type().getDeclaredField(field.component()).getAnnotation(EnglishName.class))
                    .as("%s.%s carries @EnglishName", field.type().getSimpleName(), field.component())
                    .isNotNull();
        }
    }
}
