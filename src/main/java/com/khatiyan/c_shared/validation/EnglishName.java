package com.khatiyan.c_shared.validation;

import static java.lang.annotation.ElementType.FIELD;
import static java.lang.annotation.ElementType.METHOD;
import static java.lang.annotation.ElementType.PARAMETER;
import static java.lang.annotation.ElementType.RECORD_COMPONENT;
import static java.lang.annotation.RetentionPolicy.RUNTIME;

import java.lang.annotation.Documented;
import java.lang.annotation.Retention;
import java.lang.annotation.Target;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;

/**
 * A person's name in English letters: A–Z, a–z, spaces, {@code .}, {@code '} and
 * {@code -}, starting with a letter (user, 2026-11-25). Property names,
 * descriptions, nearby places and chat stay free text in any script.
 *
 * <p>Null or blank passes: {@code @NotBlank} owns "required".
 */
@Documented
@Constraint(validatedBy = EnglishNameValidator.class)
@Target({ FIELD, METHOD, PARAMETER, RECORD_COMPONENT })
@Retention(RUNTIME)
public @interface EnglishName {

    String message() default "Use English letters for names";

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
