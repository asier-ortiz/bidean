package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Optional;
import org.locationtech.jts.geom.Envelope;

/** Camera figures per road, for the road catalogue. */
public interface CamerasByRoad {

    /** One entry for every road with at least one camera. */
    List<RoadCameras> summarize();

    /** The rectangle around the cameras of a road; empty when it has none with a position. */
    Optional<Envelope> extent(RoadCode road);

    /** Every camera with a road, a kilometre point and a position, by road and kilometre. */
    List<CameraPosition> positions();
}
