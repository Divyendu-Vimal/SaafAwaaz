# ---- Stage 1: build the React/Vite frontend ----
FROM node:20-alpine AS web-build
WORKDIR /web
COPY web/package.json web/package-lock.json* ./
RUN npm install
COPY web/ ./
RUN npm run build
# -> produces /web/dist

# ---- Stage 2: build the Express/TypeScript backend ----
FROM node:20-alpine AS server-build
WORKDIR /server
COPY server/package.json server/package-lock.json* ./
RUN npm install
COPY server/ ./
RUN npm run build
# -> produces /server/dist

# ---- Stage 3: runtime image ----
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

# Only production deps for the server.
COPY server/package.json server/package-lock.json* ./
RUN npm install --omit=dev

# Compiled server code.
COPY --from=server-build /server/dist ./dist
# Built frontend, served statically by Express from ./public.
COPY --from=web-build /web/dist ./public

EXPOSE 3000
CMD ["node", "dist/index.js"]
