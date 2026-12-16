"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { isValidAccountAddress } = require("../src/strkey");
const { buildPaymentUri, parsePaymentUri, validateRequest } = require("../src/sep7");
const { checkPaymentStatus, paymentMatches } = require("../src/horizon");

const DESTINATION = "GAAZI4TCR3TY5OJHCTJC2A4QSY6CJWJH5IAJTGKIN2ER7LBNVKOCCWN7";
const ISSUER = "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";

test("strkey validation accepts a real account address and rejects typos", () => {
  assert.equal(isValidAccountAddress(DESTINATION), true);
  assert.equal(isValidAccountAddress(ISSUER), true);
  assert.equal(isValidAccountAddress(DESTINATION.slice(0, 55) + "A"), false);
  assert.equal(isValidAccountAddress("not an address"), false);
  assert.equal(isValidAccountAddress(""), false);
});

test("buildPaymentUri creates a SEP-7 pay URI that round trips", () => {
  const uri = buildPaymentUri({
    destination: DESTINATION,
    amount: "25.5",
    memo: "invoice-001",
    message: "Thanks for the order",
  });
  assert.ok(uri.startsWith("web+stellar:pay?"));
  const parsed = parsePaymentUri(uri);
  assert.equal(parsed.destination, DESTINATION);
  assert.equal(parsed.amount, "25.5");
  assert.equal(parsed.assetCode, "XLM");
  assert.equal(parsed.memo, "invoice-001");
});

test("buildPaymentUri carries asset code and issuer for issued assets", () => {
  const uri = buildPaymentUri({
    destination: DESTINATION,
    amount: "10",
    assetCode: "USDC",
    assetIssuer: ISSUER,
  });
  const parsed = parsePaymentUri(uri);
  assert.equal(parsed.assetCode, "USDC");
  assert.equal(parsed.assetIssuer, ISSUER);
});

test("validateRequest catches bad input before a link is shared", () => {
  assert.ok(validateRequest({ destination: "nope" }).length > 0);
  assert.ok(validateRequest({ destination: DESTINATION, amount: "-5" }).length > 0);
  assert.ok(validateRequest({ destination: DESTINATION, amount: "1.12345678" }).length > 0);
  assert.ok(validateRequest({ destination: DESTINATION, assetCode: "USDC" }).length > 0);
  assert.ok(validateRequest({ destination: DESTINATION, memo: "x".repeat(29) }).length > 0);
  assert.deepEqual(validateRequest({ destination: DESTINATION, amount: "1" }), []);
});

test("paymentMatches only accepts the exact invoice payment", () => {
  const request = { destination: DESTINATION, amount: "25.5", assetCode: "XLM" };
  const payment = {
    type: "payment",
    to: DESTINATION,
    asset_type: "native",
    amount: "25.5000000",
  };
  assert.equal(paymentMatches(payment, request), true);
  assert.equal(paymentMatches({ ...payment, amount: "24.0000000" }, request), false);
  assert.equal(paymentMatches({ ...payment, to: ISSUER }, request), false);
  assert.equal(paymentMatches({ ...payment, type: "create_account" }, request), false);
});

function fakeFetch(routes) {
  return async (url) => {
    for (const [needle, body] of routes) {
      if (url.includes(needle)) {
        return { ok: true, status: 200, json: async () => body };
      }
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
}

test("checkPaymentStatus finds the paid invoice by memo", async () => {
  const fetchImpl = fakeFetch([
    [
      "/payments",
      {
        _embedded: {
          records: [
            {
              type: "payment",
              to: DESTINATION,
              from: ISSUER,
              asset_type: "native",
              amount: "25.5000000",
              transaction_hash: "abc123",
              _links: { transaction: { href: "https://horizon-testnet.stellar.org/transactions/abc123" } },
            },
          ],
        },
      },
    ],
    ["/transactions/abc123", { hash: "abc123", memo: "invoice-001", ledger: 42, created_at: "2026-12-17T00:00:00Z" }],
  ]);
  const status = await checkPaymentStatus(
    { destination: DESTINATION, amount: "25.5", memo: "invoice-001" },
    { fetchImpl }
  );
  assert.equal(status.status, "paid");
  assert.equal(status.transactionHash, "abc123");
});

test("checkPaymentStatus reports waiting and unfunded accounts", async () => {
  const empty = fakeFetch([["/payments", { _embedded: { records: [] } }]]);
  const waiting = await checkPaymentStatus({ destination: DESTINATION }, { fetchImpl: empty });
  assert.equal(waiting.status, "waiting");

  const missing = fakeFetch([]);
  const notFound = await checkPaymentStatus({ destination: DESTINATION }, { fetchImpl: missing });
  assert.equal(notFound.status, "account_not_found");
});
