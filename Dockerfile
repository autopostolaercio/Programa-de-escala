FROM node:22-alpine AS client-build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY src/client ./src/client
COPY src/web ./src/web
COPY scripts/build-client.mjs ./scripts/build-client.mjs
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY --from=client-build /app/src/web/assets ./src/web/assets
COPY scripts ./scripts
ENV NODE_ENV=production PORT=3000 DATABASE_FILE=/app/data/escala.db NODE_OPTIONS=--disable-warning=ExperimentalWarning
VOLUME /app/data
EXPOSE 3000
CMD ["node", "src/server/index.js"]
