# syntax=docker/dockerfile:1

FROM node:24-alpine AS development

ENV CI=true

WORKDIR /app

# Install dependencies from the lock file first for better layer caching.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY frontend/ ./

EXPOSE 5173

CMD ["npm", "run", "dev"]
