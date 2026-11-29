package com.khatiyan.c_shared.validation;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** People's names are English only (user, 2026-11-25). */
class EnglishNameValidatorTest {

    private final EnglishNameValidator validator = new EnglishNameValidator();

    @ParameterizedTest
    @ValueSource(strings = {"Asha Roy", "Dr. A. Rao", "D'Souza", "Ram-Kumar", "  Asha  "})
    void englishNamesPass(String name) {
        assertThat(validator.isValid(name, null)).isTrue();
    }

    @ParameterizedTest
    @ValueSource(strings = {"José", "আশা রায়", "आशा", "Asha2", "-Asha", "Asha!"})
    void otherLettersFail(String name) {
        assertThat(validator.isValid(name, null)).isFalse();
    }

    @Test
    void blankIsLeftToNotBlank() {
        assertThat(validator.isValid(null, null)).isTrue();
        assertThat(validator.isValid(" ", null)).isTrue();
    }
}
