"use strict";

const { isValidAccountAddress } = require("./strkey");

// SEP-7 payment request URIs: web+stellar:pay?destination=...&amount=...
// Any SEP-7 aware Stellar wallet can open the link and prefill the payment,
// so the payer signs in their own wallet and this app never touches a key.

const AMOUNT_PATTERN = /^\d+(\.\d{1,7})?$/;
const ASSET_CODE_PATTERN = /^[A-Za-z0-9]{1,12}$/;

function validateRequest(request) {
  const errors = [];
  if (!isValidAccountAddress(request.destination)) {
    errors.push("destination must be a valid Stellar account address");
  }
  if (request.amount !== undefined && request.amount !== "") {
    if (!AMOUNT_PATTERN.test(String(request.amount))) {
      errors.push("amount must be a positive number with at most 7 decimals");
    } else if (Number(request.amount) <= 0) {
      errors.push("amount must be greater than zero");
    }
  }
  const assetCode = request.assetCode || "XLM";
  if (!ASSET_CODE_PATTERN.test(assetCode)) {
    errors.push("assetCode must be 1 to 12 alphanumeric characters");
  }
  if (assetCode !== "XLM" && !isValidAccountAddress(request.assetIssuer)) {
    errors.push("assetIssuer must be a valid Stellar account address for non native assets");
  }
  if (request.memo && Buffer.byteLength(request.memo, "utf8") > 28) {
    errors.push("memo must fit in 28 bytes, the Stellar text memo limit");
  }
  return errors;
}

function buildPaymentUri(request) {
  const errors = validateRequest(request);
  if (errors.length > 0) {
    throw new Error(errors.join("; "));
  }
  const params = new URLSearchParams();
  params.set("destination", request.destination);
  if (request.amount) params.set("amount", String(request.amount));
  const assetCode = request.assetCode || "XLM";
  if (assetCode !== "XLM") {
    params.set("asset_code", assetCode);
    params.set("asset_issuer", request.assetIssuer);
  }
  if (request.memo) {
    params.set("memo", request.memo);
    params.set("memo_type", "MEMO_TEXT");
  }
  if (request.message) params.set("msg", request.message.slice(0, 300));
  return `web+stellar:pay?${params.toString()}`;
}

function parsePaymentUri(uri) {
  const url = new URL(uri);
  if (url.protocol !== "web+stellar:" || url.pathname !== "pay") {
    throw new Error("not a SEP-7 pay URI");
  }
  const get = (name) => url.searchParams.get(name) || undefined;
  return {
    destination: get("destination"),
    amount: get("amount"),
    assetCode: get("asset_code") || "XLM",
    assetIssuer: get("asset_issuer"),
    memo: get("memo"),
    message: get("msg"),
  };
}

module.exports = { buildPaymentUri, parsePaymentUri, validateRequest };
