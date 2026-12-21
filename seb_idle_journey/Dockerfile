FROM node:24-alpine
ARG BUILD_VERSION=0.3.1
LABEL io.hass.type="addon" io.hass.version="${BUILD_VERSION}" org.opencontainers.image.source="https://github.com/Sebtopuss/home"
ENV NODE_ENV=production
WORKDIR /app
COPY server.mjs ./
COPY web ./web
# Runs as root on purpose: Home Assistant mounts /data owned by root, and the save file lives there.
EXPOSE 8099
CMD ["node", "server.mjs"]
