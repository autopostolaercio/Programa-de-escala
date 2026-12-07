FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY config ./config
COPY src ./src
COPY scripts ./scripts
ENV NODE_ENV=production PORT=3000 DATABASE_FILE=/app/data/escala.db NODE_OPTIONS=--disable-warning=ExperimentalWarning
VOLUME /app/data
EXPOSE 3000
CMD ["node", "src/server/index.js"]
