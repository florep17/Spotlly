FROM debian:trixie-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates cmake g++ git libasio-dev libboost-dev make \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY CMakeLists.txt ./
COPY include ./include
COPY src ./src
RUN cmake -S . -B /build -DCMAKE_BUILD_TYPE=Release -DSPOTLY_BUILD_TESTS=OFF \
    && cmake --build /build --parallel 2

FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends curl libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
COPY --from=build /build/spotly_search_engine /usr/local/bin/spotly_search_engine
USER nobody
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/spotly_search_engine"]
