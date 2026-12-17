package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.RoadCode;
import org.jspecify.annotations.Nullable;

/**
 * @param active incidents in force right now
 * @param upcoming planned works and events announced but not started yet
 * @param kmMin lowest kilometre of any incident seen on the road, active or cleared
 * @param kmMax highest kilometre of any incident seen on the road, active or cleared
 * @param started incidents that began since the live feed has been watched, in force or cleared: what
 *     the history should hold of the road over the same days
 */
public record RoadIncidents(
        RoadCode road,
        int active,
        int upcoming,
        @Nullable Double kmMin,
        @Nullable Double kmMax,
        int started) {}
