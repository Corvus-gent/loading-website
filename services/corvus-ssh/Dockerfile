FROM node:24-alpine
WORKDIR /app
COPY services/corvus-ssh/package*.json services/corvus-ssh/
RUN cd services/corvus-ssh && npm ci --omit=dev --ignore-scripts
COPY services/corvus-ssh/server.mjs services/corvus-ssh/
COPY data/loading-tips.json data/
COPY js/site/shenzhen.js js/site/
COPY lib/middenstrook/frames.mjs lib/middenstrook/
USER node
CMD ["node","services/corvus-ssh/server.mjs"]
