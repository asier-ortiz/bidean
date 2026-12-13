package com.asierortiz.bidean;

import io.swagger.v3.core.converter.AnnotatedType;
import io.swagger.v3.core.converter.ModelConverter;
import io.swagger.v3.core.converter.ModelConverterContext;
import io.swagger.v3.core.util.Json;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.servers.Server;
import java.lang.reflect.RecordComponent;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.jspecify.annotations.Nullable;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** The OpenAPI document in {@code api/openapi.json}, from which the web client is generated. */
@Configuration(proxyBeanMethods = false)
class OpenApiConfiguration {

    @Bean
    OpenAPI bideanOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Bidean API")
                        .version("1")
                        .description("Live and historical road traffic for the Basque Country, from official data.")
                        .license(new License().name("MIT").url("https://opensource.org/license/mit")))
                // Same origin as the page: the web app and the API are served together.
                .servers(List.of(new Server().url("/")));
    }

    @Bean
    ModelConverter jspecifyNullability() {
        return new JSpecifyNullability();
    }

    /**
     * Carries the JSpecify null-safety of the response records into the schemas. Every component is
     * required, since the JSON always has it; those marked {@code @Nullable} may also be null. The
     * generated client then types {@code kmTo} as {@code number | null} and {@code code} as a plain
     * {@code string}, instead of making every field optional.
     */
    static final class JSpecifyNullability implements ModelConverter {

        @Override
        public @Nullable Schema<?> resolve(
                AnnotatedType type, ModelConverterContext context, Iterator<ModelConverter> chain) {
            Schema<?> resolved = chain.hasNext() ? chain.next().resolve(type, context, chain) : null;
            Class<?> raw = Json.mapper().constructType(type.getType()).getRawClass();
            // Models resolved as a reference are defined in the context under the referenced name.
            Schema<?> schema = resolved != null && resolved.get$ref() != null
                    ? context.getDefinedModels()
                            .get(resolved.get$ref().substring(resolved.get$ref().lastIndexOf('/') + 1))
                    : resolved;
            if (schema == null || !raw.isRecord() || schema.getProperties() == null) {
                return resolved;
            }
            @SuppressWarnings("rawtypes")
            Map<String, Schema> properties = schema.getProperties();
            for (RecordComponent component : raw.getRecordComponents()) {
                Schema<?> property = properties.get(component.getName());
                if (property == null) {
                    continue;
                }
                if (schema.getRequired() == null || !schema.getRequired().contains(component.getName())) {
                    schema.addRequiredItem(component.getName());
                }
                if (component.getAnnotatedType().isAnnotationPresent(Nullable.class)) {
                    properties.put(component.getName(), nullable(property));
                }
            }
            return resolved;
        }

        private static Schema<?> nullable(Schema<?> property) {
            if (property.get$ref() != null) {
                return new Schema<>().anyOf(List.of(property, new Schema<>().types(Set.of("null"))));
            }
            if (property.getTypes() != null) {
                property.addType("null");
            }
            return property;
        }
    }
}
