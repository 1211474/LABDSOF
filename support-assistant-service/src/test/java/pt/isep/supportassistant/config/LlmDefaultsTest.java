package pt.isep.supportassistant.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class LlmDefaultsTest {

    @Test
    void applicationYamlDefaultsToAvailableFlashModelAndGenerousTimeout() throws IOException {
        List<PropertySource<?>> sources = new YamlPropertySourceLoader()
                .load("test-application", new ClassPathResource("application.yml"));

        PropertySource<?> source = sources.getFirst();
        assertThat(source.getProperty("assistant.llm.model"))
                .isEqualTo("${LLM_MODEL:gemini-3.1-flash-lite}");
        assertThat(source.getProperty("assistant.llm.timeout-ms"))
                .isEqualTo("${LLM_TIMEOUT_MS:20000}");
    }
}
