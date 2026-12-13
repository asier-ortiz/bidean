package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.RoadCode;
import org.jspecify.annotations.Nullable;

/**
 * @param active incidents in force right now
 * @param upcoming planned works and events announced but not started yet
 * @param kmMin lowest kilometre of any incident seen on the road, active or cleared
 * @param kmMax highest kilometre of any incident seen on the road, active or cleared
 */
public record RoadIncidents(
        RoadCode road,
        int active,
        int upcoming,
        @Nullable Double kmMin,
        @Nullable Double kmMax) {}
