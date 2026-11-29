package com.khatiyan.c_shared.validation;

import java.util.regex.Pattern;

import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;

/** Checks {@link EnglishName}: trimmed, then a letter followed by letters, spaces, {@code .}, {@code '} or {@code -}. */
public class EnglishNameValidator implements ConstraintValidator<EnglishName, String> {

    private static final Pattern ENGLISH_NAME = Pattern.compile("^[A-Za-z][A-Za-z .'-]*$");

    @Override
    public boolean isValid(String value, ConstraintValidatorContext context) {
        if (value == null || value.isBlank()) {
            return true;
        }
        return ENGLISH_NAME.matcher(value.strip()).matches();
    }
}
