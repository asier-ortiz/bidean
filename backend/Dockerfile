# syntax=docker/dockerfile:1

# Build: dependencies first, so source changes reuse their layer.
FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace
COPY .mvn/ .mvn/
COPY mvnw pom.xml ./
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q dependency:go-offline
COPY src/ src/
RUN --mount=type=cache,target=/root/.m2 ./mvnw -B -q package -DskipTests -Dspotless.check.skip=true -Djacoco.skip=true \
    && java -Djarmode=tools -jar target/bidean-*.jar extract --layers --launcher --destination extracted

# Runtime: the JRE only, the jar's layers from least to most often changed, and a user without privileges.
FROM eclipse-temurin:25-jre
# The operating system's security fixes as of the build, rather than as of the base image's last
# rebuild: the release refuses images with fixable HIGH or CRITICAL vulnerabilities. Ubuntu's base
# image also ships Pebble, Canonical's service manager, outside any package, so no upgrade reaches
# it; the container starts Java directly and never runs it, so it goes.
RUN apt-get update \
    && apt-get upgrade --yes --no-install-recommends \
    && rm -rf /var/lib/apt/lists/* /usr/bin/pebble /var/lib/pebble \
    && groupadd --system bidean && useradd --system --gid bidean --uid 10001 bidean
WORKDIR /app
COPY --from=build /workspace/extracted/dependencies/ ./
COPY --from=build /workspace/extracted/spring-boot-loader/ ./
COPY --from=build /workspace/extracted/snapshot-dependencies/ ./
COPY --from=build /workspace/extracted/application/ ./

# Java's AOT cache (JEP 483/514): a training run records the classes loaded and linked during startup,
# and later starts read them from the cache. The run stops once the context has refreshed, with a
# profile that needs neither the database nor the network.
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -Dspring.profiles.active=training \
        org.springframework.boot.loader.launch.JarLauncher \
    && chown bidean:bidean app.aot

USER bidean
EXPOSE 8081
# The release this image is, for the application to say which one is running (bidean.version). Last,
# so that a new number rebuilds nothing above it.
ARG VERSION=dev
ENV SPRING_PROFILES_ACTIVE=container BIDEAN_VERSION=${VERSION}
# Five minutes to start before a failed check counts: on 21 Dec 2026 the server, busy pulling the
# images, took 173 s to start a backend it starts in 40, and the update gave up on it and left the
# frontend stopped. Checked every 5 s meanwhile, it is healthy as soon as it is ready.
HEALTHCHECK --interval=15s --timeout=5s --start-period=5m --start-interval=5s --retries=5 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/8081 && printf 'GET /actuator/health/readiness HTTP/1.0\\r\\n\\r\\n' >&3 && grep -q '\"UP\"' <&3"]
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-XX:MaxRAMPercentage=75", "org.springframework.boot.loader.launch.JarLauncher"]
