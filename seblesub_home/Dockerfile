# Stage 1: build the phone app (Preact + Vite). Nothing from here but dist/ reaches the final image.
FROM node:24-alpine AS web
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY server ./server
COPY web ./web
RUN npm run build

# Stage 2: the server has zero runtime dependencies; Node runs the TypeScript directly.
FROM node:24-alpine
ARG BUILD_VERSION=1.0.0-beta.11
LABEL io.hass.type="addon" io.hass.version="${BUILD_VERSION}" org.opencontainers.image.source="https://github.com/Sebtopuss/home"
ENV NODE_ENV=production SEBLESUB_PUBLIC=/app/dist
WORKDIR /app
COPY package.json ./
COPY server ./server
COPY --from=web /src/dist ./dist
# Runs as root on purpose: Home Assistant mounts /data owned by root, and settings are saved there.
EXPOSE 8099
CMD ["node", "--experimental-strip-types", "--no-warnings", "server/main.ts"]
