# The TLSNotary verifier for ride sync (see README.md here).
FROM rust:1.95-bookworm AS build
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/usr/local/cargo/git \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked && cp target/release/tlsn-verifier /tlsn-verifier

FROM debian:bookworm-slim
ARG GIT_COMMIT=unknown
LABEL org.opencontainers.image.revision=$GIT_COMMIT
COPY --from=build /tlsn-verifier /usr/local/bin/tlsn-verifier
USER nobody
ENV LISTEN=0.0.0.0:7047
EXPOSE 7047
CMD ["tlsn-verifier"]
