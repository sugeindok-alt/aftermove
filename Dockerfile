# Aftermove: the site and the online game server in one container.
# Build:  docker build -t aftermove .     (or: fly deploy, which builds remotely)
# Run:    docker run -p 8080:8080 -v aftermove-data:/data aftermove

FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json LICENSE ./
COPY scripts ./scripts
# postinstall copies Stockfish and the licenses into public/.
RUN npm ci
COPY . .
RUN npm run build && node scripts/build-server.mjs

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=8080 \
    DATA_FILE=/data/users.json
COPY package.json package-lock.json ./
# Only runtime packages (ws, chess.js); no install scripts needed.
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/.server ./.server
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8080
CMD ["node", ".server/server.mjs"]
