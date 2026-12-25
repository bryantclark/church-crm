# Both steps run on the building machine's own chip, since what they make runs on any.
FROM --platform=$BUILDPLATFORM node:22-slim AS web
WORKDIR /src
COPY package*.json tsconfig.base.json ./
COPY app/package.json app/
COPY server/package.json server/
COPY e2e/package.json e2e/
RUN npm ci
COPY app app
ENV EXPO_NO_TELEMETRY=1
ARG EXPO_PUBLIC_MAP_STYLE
RUN npm run build -w app

FROM --platform=$BUILDPLATFORM node:22-slim AS packages
WORKDIR /src
COPY package*.json ./
COPY app/package.json app/
COPY server/package.json server/
COPY e2e/package.json e2e/
RUN npm ci --omit=dev -w server

FROM node:22-slim
WORKDIR /src
ENV NODE_ENV=production
COPY --from=packages /src .
COPY server server
COPY --from=web /src/app/dist app/dist
USER node
CMD ["node", "server/src/index.ts"]
