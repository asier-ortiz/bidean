package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;

/**
 * A camera's kilometre point and position: on roads the history knows little about, the only points
 * where both are known.
 *
 * @param longitude WGS 84
 * @param latitude WGS 84
 */
public record CameraPosition(RoadCode road, double km, double longitude, double latitude) {}
