# syntax=docker/dockerfile:1
# Đốt Trường Simulator – 1 container chạy NestJS, phục vụ luôn giao diện React đã build.

# ---------- Bước 1: build ----------
FROM node:22-alpine AS build
WORKDIR /app

COPY backend/package.json backend/package-lock.json backend/
COPY frontend/package.json frontend/package-lock.json frontend/
RUN npm ci --prefix backend && npm ci --prefix frontend

COPY backend backend
COPY frontend frontend
RUN npm run build --prefix frontend \
 && npm run build --prefix backend \
 && npm prune --omit=dev --prefix backend

# ---------- Bước 2: chạy ----------
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

COPY --from=build /app/backend/package.json backend/package.json
COPY --from=build /app/backend/node_modules backend/node_modules
COPY --from=build /app/backend/dist backend/dist
COPY --from=build /app/frontend/dist frontend/dist

# Thư mục lưu bảng xếp hạng (gắn volume vào đây để giữ dữ liệu)
RUN mkdir -p backend/data && chown node:node backend/data
VOLUME ["/app/backend/data"]

USER node
WORKDIR /app/backend
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/health" > /dev/null || exit 1
CMD ["node", "dist/main.js"]
