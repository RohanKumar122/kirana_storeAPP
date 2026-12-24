# Stage 1: build the frontend (React + Vite) into frontend/dist
FROM node:22-bookworm-slim AS frontend
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci --workspace=frontend
COPY frontend ./frontend
RUN npm run build --workspace=frontend

# Stage 2: backend production dependencies only
FROM node:22-bookworm-slim AS backend-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/
COPY frontend/package.json ./frontend/
RUN npm ci --workspace=backend --omit=dev

# Stage 3: runtime (the backend serves the API and the built frontend)
FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=backend-deps /app/node_modules ./node_modules
COPY --from=frontend /app/frontend/dist ./frontend/dist
COPY package.json ./
COPY backend/package.json ./backend/
COPY backend/src ./backend/src
RUN mkdir -p data/uploads && chown -R node:node data
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD node -e "fetch('http://localhost:4000/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "backend/src/index.js"]
