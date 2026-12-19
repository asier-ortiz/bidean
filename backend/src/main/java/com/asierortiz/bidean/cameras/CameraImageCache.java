package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.cameras.CameraImages.CameraImage;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Expiry;
import com.github.benmanes.caffeine.cache.Ticker;
import java.time.Duration;
import java.time.Instant;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.cache.autoconfigure.CacheManagerCustomizer;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Where the snapshots fetched from the publishers are kept, in memory and nowhere else. The other
 * caches last a minute (see {@code spring.cache.caffeine.spec}); a snapshot is good until its camera
 * publishes the next one, four to twenty minutes later, and a minute's cache had each downloaded
 * again several times over for whoever kept a page open.
 */
@Configuration(proxyBeanMethods = false)
class CameraImageCache {

    static final String NAME = "camera-images";

    /**
     * How long the snapshot a camera is known to have is kept. It is asked for by camera and by the
     * time of its snapshot, so a newer one is fetched as soon as {@link CameraSnapshots} learns of
     * it, whatever is kept here; this only bounds how old an image can get should that check stop
     * learning.
     */
    static final Duration KEPT = Duration.ofMinutes(10);

    /**
     * How long any other image is kept: of a camera whose snapshot's time is not known, or older than
     * the snapshot asked for, as a publisher's servers do not all get the new one at once.
     */
    static final Duration UNSURE = Duration.ofMinutes(1);

    /**
     * Snapshots are 20–700 KB, under 200 KB on average, and there are two hundred cameras: room for
     * the latest of each and for the one before it, and a small part of the memory the backend has. Past
     * it the least asked for go first.
     */
    static final long MAX_BYTES = 64L * 1024 * 1024;

    /** A test brings its own clock; anywhere else it is the system's. */
    @Bean
    CacheManagerCustomizer<CaffeineCacheManager> cameraImageCacheSetup(ObjectProvider<Ticker> ticker) {
        return caches -> caches.registerCustomCache(NAME, build(ticker.getIfAvailable(Ticker::systemTicker)));
    }

    static Cache<Object, Object> build(Ticker ticker) {
        return Caffeine.newBuilder()
                .maximumWeight(MAX_BYTES)
                .weigher((Object key, Object value) -> value instanceof CameraImage image ? image.bytes().length : 1)
                // From when it was fetched, not from when it was last asked for: an image always in
                // demand would otherwise never be fetched again.
                .expireAfter(Expiry.writing(CameraImageCache::keptFor))
                .ticker(ticker)
                .recordStats()
                .build();
    }

    static Duration keptFor(Object key, Object value) {
        boolean theOneAskedFor = key instanceof Snapshot asked
                && value instanceof CameraImage image
                && asked.at() != null
                && image.at() != null
                && !image.at().isBefore(asked.at());
        return theOneAskedFor ? KEPT : UNSURE;
    }

    /** @param at when the camera took it, null while not known */
    record Snapshot(String cameraId, @Nullable Instant at) {}
}
