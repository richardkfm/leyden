FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
# SQL migrations, applied by the server at start.
COPY --from=build /app/drizzle ./drizzle
COPY package.json ./
# Market data cache; a volume in compose keeps it across restarts.
RUN mkdir -p .cache && chown node:node .cache
USER node
EXPOSE 3000
CMD ["node", "build"]
