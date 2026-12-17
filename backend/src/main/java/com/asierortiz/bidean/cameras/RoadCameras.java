package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;
import org.jspecify.annotations.Nullable;

/**
 * @param cameras how many cameras the road has that still publish snapshots
 * @param kmMin kilometre of the first camera, when the publishers give one
 * @param kmMax kilometre of the last camera
 */
public record RoadCameras(
        RoadCode road,
        int cameras,
        @Nullable Double kmMin,
        @Nullable Double kmMax) {}
