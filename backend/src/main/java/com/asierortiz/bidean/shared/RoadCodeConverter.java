package com.asierortiz.bidean.shared;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.jspecify.annotations.Nullable;

/** Stores a {@link RoadCode} as its canonical text in every entity that has one. */
@Converter(autoApply = true)
public class RoadCodeConverter implements AttributeConverter<RoadCode, String> {

    @Override
    public @Nullable String convertToDatabaseColumn(@Nullable RoadCode road) {
        return road == null ? null : road.value();
    }

    @Override
    public @Nullable RoadCode convertToEntityAttribute(@Nullable String value) {
        return value == null ? null : new RoadCode(value);
    }
}
