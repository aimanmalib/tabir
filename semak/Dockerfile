# Public domain check (semak/): Node running the TypeScript sources, no build step.
# Build from the repository root: docker build -f semak/Dockerfile .
# Mounts at run time: /konfig/agen/awam.json and /konfig/t3.json (read only), /state/semak (the counts).
FROM node:22.23.5-alpine AS pakej
WORKDIR /app
COPY package.json package-lock.json ./
COPY cli/package.json cli/
COPY pengawal/package.json pengawal/
COPY papan/package.json papan/
COPY semak/package.json semak/
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund -w @tabir/cli -w @tabir/semak

FROM node:22.23.5-alpine
# Base packages with their published fixes. The service needs node only, so npm goes.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules /opt/yarn* /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /usr/local/bin/yarn*
WORKDIR /app
COPY --from=pakej /app/node_modules node_modules
COPY package.json ./
COPY cli/package.json cli/lalai.json cli/
COPY cli/src cli/src
COPY cli/bahasa cli/bahasa
COPY semak/package.json semak/jalan.js semak/
COPY semak/src semak/src
ENV NODE_ENV=production TABIR_KONFIG_DIR=/konfig TABIR_STATE_DIR=/state
USER node
EXPOSE 8080
HEALTHCHECK --interval=120s --timeout=5s --start-period=30s --start-interval=2s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/sihat
CMD ["node", "semak/jalan.js"]
