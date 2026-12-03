package pt.isep.careplatform.integration.external;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import pt.isep.careplatform.config.ExternalDataProperties;
import pt.isep.careplatform.entity.ServiceType;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CkanServiceRegistryClientTest {

    private final AtomicReference<String> capturedQuery = new AtomicReference<>();
    private HttpServer server;

    @AfterEach
    void stopServer() {
        if (server != null) {
            server.stop(0);
        }
    }

    @Test
    void parsesRecordsFromASuccessfulResponse() throws IOException {
        startServer(200, "{\"success\":true,\"result\":{\"records\":["
                + "{\"_id\":1,\"nome\":\"Farmácia Lemos\",\"telefone\":\"+351225000001\"}]}}");

        var records = client().fetchRecords();

        assertThat(records).hasSize(1);
        assertThat(records.getFirst()).containsEntry("nome", "Farmácia Lemos");
        assertThat(capturedQuery.get()).contains("resource_id=demo-resource", "limit=200");
    }

    @Test
    void toleratesExtraFieldsOnARealisticCkanResponse() throws IOException {
        startServer(200, "{\"help\":\"https://dados.gov.pt/api/3/action/help_show\",\"success\":true,"
                + "\"result\":{\"resource_id\":\"demo-resource\",\"fields\":[],\"total\":1,"
                + "\"_links\":{\"start\":\"/x\"},\"records\":["
                + "{\"_id\":1,\"nome\":\"Farmácia Lemos\",\"telefone\":\"+351225000001\","
                + "\"extra_government_column\":\"ignored\"}]}}");

        var records = client().fetchRecords();

        assertThat(records).hasSize(1);
        assertThat(records.getFirst()).containsEntry("nome", "Farmácia Lemos");
    }

    @Test
    void returnsEmptyListWhenResultHasNoRecords() throws IOException {
        startServer(200, "{\"success\":true,\"result\":{}}");

        assertThat(client().fetchRecords()).isEmpty();
    }

    @Test
    void rejectsUnsuccessfulResponses() throws IOException {
        startServer(200, "{\"success\":false,\"result\":null}");

        assertThatThrownBy(() -> client().fetchRecords())
                .isInstanceOf(ExternalDataFetchException.class)
                .hasMessageContaining("not successful");
    }

    @Test
    void wrapsTransportErrors() throws IOException {
        startServer(500, "{\"error\":\"down\"}");

        assertThatThrownBy(() -> client().fetchRecords())
                .isInstanceOf(ExternalDataFetchException.class)
                .hasMessageContaining("CKAN request failed");
    }

    private void startServer(int status, String responseJson) throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/api/3/action/datastore_search", exchange -> {
            capturedQuery.set(exchange.getRequestURI().getQuery());

            byte[] payload = responseJson.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, payload.length);
            try (OutputStream output = exchange.getResponseBody()) {
                output.write(payload);
            }
        });
        server.start();
    }

    private CkanServiceRegistryClient client() {
        ExternalDataProperties properties = new ExternalDataProperties(
                true, "http://127.0.0.1:" + server.getAddress().getPort(), "demo-resource",
                UUID.randomUUID(), ServiceType.PHARMACY, "Porto", 3_600_000L, 2_000, 200,
                "_id", "nome", "concelho", "horario", "telefone");

        RestClient restClient = RestClient.builder().baseUrl(properties.baseUrl()).build();
        return new CkanServiceRegistryClient(restClient, properties);
    }
}
