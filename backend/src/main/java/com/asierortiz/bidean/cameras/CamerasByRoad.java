package com.asierortiz.bidean.cameras;

import java.util.List;

/** Camera figures per road, for the road catalogue. */
public interface CamerasByRoad {

    /** One entry for every road with at least one camera. */
    List<RoadCameras> summarize();
}
