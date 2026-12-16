"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const { buildPaymentUri, validateRequest } = require("./sep7");
const { checkPaymentStatus } = require("./horizon");

const INDEX_HTML = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"));

function sendJson(response, status, body) {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    request.on("data", (chunk) => chunks.push(chunk));
    request.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    request.on("error", reject);
  });
}

function requestFromQuery(url) {
  const get = (name) => url.searchParams.get(name) || undefined;
  return {
    destination: get("destination"),
    amount: get("amount"),
    assetCode: get("assetCode"),
    assetIssuer: get("assetIssuer"),
    memo: get("memo"),
    message: get("message"),
  };
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  try {
    if (url.pathname === "/" && request.method === "GET") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end(INDEX_HTML);
      return;
    }
    if (url.pathname === "/api/request" && request.method === "POST") {
      const body = await readJsonBody(request);
      const errors = validateRequest(body);
      if (errors.length > 0) {
        sendJson(response, 400, { errors });
        return;
      }
      sendJson(response, 200, { uri: buildPaymentUri(body), request: body });
      return;
    }
    if (url.pathname === "/api/status" && request.method === "GET") {
      const paymentRequest = requestFromQuery(url);
      const errors = validateRequest(paymentRequest);
      if (errors.length > 0) {
        sendJson(response, 400, { errors });
        return;
      }
      const network = url.searchParams.get("network") || "testnet";
      const status = await checkPaymentStatus(paymentRequest, { network });
      sendJson(response, 200, status);
      return;
    }
    sendJson(response, 404, { errors: ["not found"] });
  } catch (error) {
    sendJson(response, 500, { errors: [error.message] });
  }
});

if (require.main === module) {
  const port = Number(process.env.PORT || 4173);
  server.listen(port, () => {
    console.log(`OrbitPay Link running at http://localhost:${port}`);
  });
}

module.exports = { server };
