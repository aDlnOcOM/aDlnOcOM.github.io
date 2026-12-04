FROM node:22-alpine
WORKDIR /service
COPY policy.mjs server.mjs ./
USER node
CMD ["node", "server.mjs"]
