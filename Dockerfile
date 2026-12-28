# Bun installs packages and runs the build. Node runs the app (docs/adr/0001).
FROM node:24-slim AS base
WORKDIR /app

FROM base AS tools
# Keep the version the same as `packageManager` in package.json.
COPY --from=oven/bun:1.4.5-slim /usr/local/bin/bun /usr/local/bin/bun
COPY package.json bun.lock ./

FROM tools AS build
# The build reads the commit from .git (docs/adr/0050). Without one, it shows only the version.
RUN apt-get update && apt-get install -y --no-install-recommends git
RUN bun install --frozen-lockfile --ignore-scripts
COPY . .
RUN bun run build

FROM tools AS dependencies
RUN bun install --frozen-lockfile --ignore-scripts --production

FROM base
ENV NODE_ENV=production
# Not 3000, which many self-hosted apps already use.
ENV PORT=6227
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/build ./build
COPY package.json ./
COPY drizzle ./drizzle
# The commands that reset a password or turn off 2FA, and the source they run from.
COPY scripts ./scripts
COPY src/lib/server ./src/lib/server
COPY docker/entrypoint.sh ./docker/
# The database's folder and the backups folder. A new volume mounted on one gets the same owner.
RUN mkdir /data /backups && chown node:node /data /backups
USER node
EXPOSE 6227
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --start-interval=2s --retries=3 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:' + process.env.PORT + '/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
ENTRYPOINT ["sh", "/app/docker/entrypoint.sh"]
CMD ["node", "build"]
