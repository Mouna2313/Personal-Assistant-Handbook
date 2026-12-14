# Builds one image that serves both the API and the screens.

# ---- build the new app as plain files (frontend/out) ----
FROM node:22-slim AS screens
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build:static

# ---- build: compile the backend ----
FROM node:22-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci
COPY backend/ ./
RUN npx prisma generate && npm run build && npm prune --omit=dev

# ---- run ----
FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
ENV NODE_ENV=production
WORKDIR /app/backend
COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/backend/prisma ./prisma
COPY backend/package.json ./
COPY --from=screens /app/frontend/out /app/screens
# The backend serves the new app's files. legacy-frontend is no longer part of the image.
ENV FRONTEND_DIR=/app/screens
USER node
EXPOSE 4000
# Apply any new database migrations, then start. The host sets PORT.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
