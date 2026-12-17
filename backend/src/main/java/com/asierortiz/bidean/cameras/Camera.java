package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.hibernate.annotations.Immutable;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Point;

/** Read model of a camera; rows are written by {@link CameraIngestion} with plain SQL. */
@Entity
@Immutable
@Table(name = "camera")
class Camera {

    @Id
    private String id;

    private String sourceId;
    private String name;
    private @Nullable RoadCode road;
    private @Nullable Double km;
    private @Nullable String address;
    private @Nullable String imageUrl;
    private @Nullable Point location;
    private Instant updatedAt;
    private @Nullable Instant imageAt;

    protected Camera() {
        this.id = "";
        this.sourceId = "";
        this.name = "";
        this.updatedAt = Instant.EPOCH;
    }

    String id() {
        return id;
    }

    String sourceId() {
        return sourceId;
    }

    String name() {
        return name;
    }

    @Nullable RoadCode road() {
        return road;
    }

    @Nullable Double km() {
        return km;
    }

    @Nullable String address() {
        return address;
    }

    @Nullable String imageUrl() {
        return imageUrl;
    }

    @Nullable Point location() {
        return location;
    }

    Instant updatedAt() {
        return updatedAt;
    }

    /** When the latest snapshot was taken, as its publisher says; null until known. */
    @Nullable Instant imageAt() {
        return imageAt;
    }
}
