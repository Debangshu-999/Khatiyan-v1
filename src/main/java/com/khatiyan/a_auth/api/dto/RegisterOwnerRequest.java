package com.khatiyan.a_auth.api.dto;

import com.khatiyan.c_shared.validation.EnglishName;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record RegisterOwnerRequest(
    @NotBlank @Size(max = 15) String phone,
    @NotBlank @Email(message = "Enter a valid email address") @Size(max = 254) String email,
    @NotBlank @Size(max = 120) @EnglishName String fullName
) {}