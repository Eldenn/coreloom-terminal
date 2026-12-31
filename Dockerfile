# One image: the API, which also serves the web app.
FROM --platform=$BUILDPLATFORM ghcr.io/pnpm/pnpm:11.5.2 AS pnpm

# The build only makes JavaScript, so it runs once, on the builder's own architecture.
FROM --platform=$BUILDPLATFORM node:26.3.0-slim AS build
COPY --from=pnpm /opt/pnpm /opt/pnpm
RUN ln -s /opt/pnpm/pnpm /usr/local/bin/pnpm
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @coreloom-terminal/api --filter @coreloom-terminal/web run build
RUN pnpm --filter @coreloom-terminal/api deploy --legacy --prod --ignore-scripts /deploy
RUN mv /deploy/node_modules apps/api/build/node_modules && mv apps/web/dist apps/api/build/public

FROM node:26.3.0-alpine
ARG TERMINAL_VERSION
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3333 TERMINAL_VERSION=$TERMINAL_VERSION
COPY --from=build /repo/apps/api/build /app
COPY hub/start.sh /app/start.sh
WORKDIR /app
USER node
EXPOSE 3333
CMD ["sh", "start.sh"]
