FROM node:22-alpine AS dependencies
WORKDIR /app
RUN apk add --no-cache openssl
COPY package*.json ./
RUN npm ci

FROM dependencies AS development
COPY . .
ARG DATABASE_URL=postgresql://build:build@localhost:5432/build?schema=public
ENV DATABASE_URL=${DATABASE_URL}
RUN npm run db:generate
EXPOSE 3000 3031 3032
CMD ["npm", "run", "dev", "--", "--hostname", "0.0.0.0"]

FROM dependencies AS build
WORKDIR /app
COPY . .
ARG NEXT_PUBLIC_REALTIME_URL=/
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build?schema=public
ENV AUTH_SECRET=build-only-placeholder-secret-32-characters
ENV MONITOR_HEADERS_KEY=build-only-placeholder-key-32-characters
ENV AUTH_URL=http://localhost:3000
ENV NEXT_PUBLIC_REALTIME_URL=${NEXT_PUBLIC_REALTIME_URL}
RUN npm run db:generate \
  && npm run build \
  && npm run worker:build \
  && npm run realtime:build

FROM build AS production-dependencies
RUN npm prune --omit=dev

FROM node:22-alpine AS app
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/.next ./.next
COPY --chown=node:node --from=build /app/public ./public
COPY --chown=node:node --from=build /app/package.json ./package.json
COPY --chown=node:node --from=build /app/next.config.ts ./next.config.ts
RUN mkdir -p .next/cache && chown -R node:node /app
USER node
EXPOSE 3000
CMD ["npm", "run", "start", "--", "--hostname", "0.0.0.0"]

FROM node:22-alpine AS worker
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node --from=production-dependencies /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/.worker-dist ./.worker-dist
USER node
EXPOSE 3031
CMD ["node", ".worker-dist/worker/index.js"]

FROM node:22-alpine AS realtime
WORKDIR /app
RUN apk add --no-cache openssl
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
COPY --chown=node:node --from=production-dependencies /app/node_modules ./node_modules
COPY --chown=node:node --from=build /app/.realtime-dist ./.realtime-dist
USER node
EXPOSE 3032
CMD ["node", ".realtime-dist/realtime/index.js"]

FROM build AS migrate
CMD ["npm", "run", "db:migrate:deploy"]
