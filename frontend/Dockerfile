ARG FRONTEND_SOURCE=compiled

FROM node:22-bookworm-slim AS compiled
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY index.html tsconfig*.json vite.config.ts ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM scratch AS prebuilt
COPY dist /app/dist

FROM ${FRONTEND_SOURCE} AS assets

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=assets /app/dist /usr/share/nginx/html
