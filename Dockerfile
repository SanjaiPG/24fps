FROM node:24-bookworm-slim AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ .
RUN npm run build

FROM rust:1-bookworm AS server
WORKDIR /app
COPY backend/ .
RUN cargo build --release --locked

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=server /app/target/release/syncframe .
COPY --from=web /web/dist public
ENV BIND=0.0.0.0:3000
USER 65532:65532
EXPOSE 3000
CMD ["./syncframe"]
