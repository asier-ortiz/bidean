package com.asierortiz.bidean.cameras;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.cameras.CameraImageCache.Snapshot;
import com.asierortiz.bidean.cameras.CameraImages.CameraImage;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

class CameraImageCacheTests {

    static final Instant AT = Instant.parse("2026-12-17T09:28:08Z");

    @Test
    void keepsForLongOnlyTheSnapshotAskedFor() {
        assertThat(CameraImageCache.keptFor(new Snapshot("2:77", AT), image(1, AT)))
                .isEqualTo(CameraImageCache.KEPT);
        // The camera has published again and the check has not learnt of it yet.
        assertThat(CameraImageCache.keptFor(new Snapshot("2:77", AT), image(1, AT.plusSeconds(240))))
                .isEqualTo(CameraImageCache.KEPT);

        assertThat(CameraImageCache.keptFor(new Snapshot("2:77", AT), image(1, AT.minusSeconds(240))))
                .isEqualTo(CameraImageCache.UNSURE);
        assertThat(CameraImageCache.keptFor(new Snapshot("2:77", AT), image(1, null)))
                .isEqualTo(CameraImageCache.UNSURE);
        assertThat(CameraImageCache.keptFor(new Snapshot("2:77", null), image(1, AT)))
                .isEqualTo(CameraImageCache.UNSURE);
    }

    @Test
    void holdsNoMoreThanItsShareOfTheMemory() {
        Cache<Object, Object> cache = CameraImageCache.build(Ticker.systemTicker());
        int megabyte = 1024 * 1024;
        int images = (int) (CameraImageCache.MAX_BYTES / megabyte) * 2;

        for (int i = 0; i < images; i++) {
            cache.put(new Snapshot("2:" + i, AT), image(megabyte, AT));
        }
        cache.cleanUp();

        long held = cache.asMap().values().stream()
                .mapToLong(image -> ((CameraImage) image).bytes().length)
                .sum();
        assertThat(held).isPositive().isLessThanOrEqualTo(CameraImageCache.MAX_BYTES);
    }

    private static CameraImage image(int bytes, Instant at) {
        return new CameraImage(new byte[bytes], MediaType.IMAGE_JPEG, at);
    }
}
