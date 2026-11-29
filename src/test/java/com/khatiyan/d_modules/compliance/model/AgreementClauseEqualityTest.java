package com.khatiyan.d_modules.compliance.model;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;

import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/**
 * A clause read back from JSON equals the one written (2026-11-28).
 *
 * <p>Hibernate decides whether a JSON column changed by comparing the loaded
 * value with a copy of it. Without value equality every load of an agreement
 * looked changed, so any write transaction that read one (asking for the
 * signing code) bumped its version, and the tenant's Accept then failed as
 * "The data has changed since you opened it" however often they retried.
 */
class AgreementClauseEqualityTest {

    private static final JsonMapper MAPPER = JsonMapper.builder().build();

    @Test
    void aClauseReadBackFromJsonEqualsTheOneWritten() {
        List<AgreementClause> clauses = List.of(
                AgreementClause.main(MainClauseType.values()[0], "Rent", List.of(ClauseParagraph.text("Pay by the 5th.")), 1),
                AgreementClause.misc(MiscClauseType.values()[0], 1));

        List<AgreementClause> copy = MAPPER.readValue(
                MAPPER.writeValueAsString(clauses), new TypeReference<List<AgreementClause>>() { });

        assertThat(copy).isEqualTo(clauses);
        assertThat(copy.getFirst().hashCode()).isEqualTo(clauses.getFirst().hashCode());
    }

    @Test
    void aChangedClauseIsNotEqual() {
        AgreementClause one = AgreementClause.main(MainClauseType.values()[0], "Rent", List.of(ClauseParagraph.text("A")), 1);
        AgreementClause other = AgreementClause.main(MainClauseType.values()[0], "Rent", List.of(ClauseParagraph.text("B")), 1);

        assertThat(one).isNotEqualTo(other);
    }
}
