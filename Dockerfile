# One image runs the whole app: the API and the built website.

# 1. Build the website
FROM node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# Optional: shown on the privacy page (docker build --build-arg VITE_CONTACT_EMAIL=...)
ARG VITE_CONTACT_EMAIL=
ENV VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL
RUN npm run build

# 2. Build the API and keep only its runtime dependencies
FROM node:22-slim AS backend
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

# 3. Small runtime image
FROM node:22-slim
# Fonts are needed to draw PDFs that do not embed theirs (PDF to JPG / PowerPoint).
# LibreOffice Writer does the Word to PDF conversion.
RUN apt-get update \
 && apt-get install -y --no-install-recommends fonts-liberation fontconfig \
    libreoffice-writer default-jre-headless \
 && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production \
    PORT=10000 \
    TRUST_PROXY=1 \
    NODE_OPTIONS=--max-old-space-size=384

WORKDIR /app/backend
COPY --from=backend /app/backend/node_modules ./node_modules
COPY --from=backend /app/backend/dist ./dist
COPY --from=backend /app/backend/package.json ./
COPY --from=frontend /app/frontend/dist /app/frontend/dist

RUN mkdir -p uploads converted && chown -R node:node /app
USER node

EXPOSE 10000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||10000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
