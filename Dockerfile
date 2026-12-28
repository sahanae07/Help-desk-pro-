# Stage 1: Build React frontend
FROM node:20-slim AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Production Node.js + Express + Prisma SQLite server
FROM node:20-slim AS runtime
WORKDIR /app/server

# OpenSSL is required by Prisma's SQLite query engine on Debian slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

COPY server/package*.json ./
RUN npm ci --omit=dev

COPY server/prisma ./prisma
RUN npx prisma generate

COPY server/src ./src
COPY server/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh

# Copy built frontend into /app/client/dist (Express serves it automatically)
COPY --from=client-build /app/client/dist /app/client/dist

# Default persistent storage directory (mount a cloud volume at /data)
RUN mkdir -p /data/uploads

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4000 \
    DATABASE_URL="file:/data/helpdesk.db" \
    UPLOADS_DIR="/data/uploads" \
    SHOW_DEMO_ACCOUNTS="false" \
    SEED_DEMO_DATA="false"

EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 4000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["./docker-entrypoint.sh"]
