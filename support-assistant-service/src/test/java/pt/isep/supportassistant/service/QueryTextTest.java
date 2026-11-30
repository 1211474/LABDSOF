package pt.isep.supportassistant.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class QueryTextTest {

    @Test
    void containsKeywordIgnoresBlankAndNullKeywords() {
        assertThat(QueryText.containsKeyword("farmacias abertas", "   ")).isFalse();
        assertThat(QueryText.containsKeyword("farmacias abertas", null)).isFalse();
    }

    @Test
    void containsPhraseIgnoresBlankAndNullPhrases() {
        assertThat(QueryText.containsPhrase("perto da boavista", "   ")).isFalse();
        assertThat(QueryText.containsPhrase("perto da boavista", null)).isFalse();
    }
}
