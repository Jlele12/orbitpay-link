"use strict";

// Read only Horizon client. It answers one question for a payment request:
// has a matching payment landed on the destination account yet.

const NETWORKS = {
  testnet: "https://horizon-testnet.stellar.org",
  public: "https://horizon.stellar.org",
};

function amountsEqual(a, b) {
  // Horizon returns amounts as decimal strings with 7 places.
  return Number(a) === Number(b);
}

function paymentMatches(payment, request) {
  if (payment.type !== "payment" && payment.type !== "path_payment_strict_receive") {
    return false;
  }
  if (payment.to !== request.destination) return false;
  const assetCode = request.assetCode || "XLM";
  if (assetCode === "XLM") {
    if (payment.asset_type !== "native") return false;
  } else {
    if (payment.asset_code !== assetCode) return false;
    if (payment.asset_issuer !== request.assetIssuer) return false;
  }
  if (request.amount && !amountsEqual(payment.amount, request.amount)) return false;
  return true;
}

async function fetchJson(fetchImpl, url) {
  const response = await fetchImpl(url, { headers: { accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Horizon answered ${response.status} for ${url}`);
  return response.json();
}

// Checks recent payments to the destination account. When the request has a
// memo, the matching transaction memo must match too, which is how a seller
// tells two invoices of the same amount apart.
async function checkPaymentStatus(request, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const base = NETWORKS[options.network || "testnet"];
  if (!base) throw new Error(`unknown network ${options.network}`);

  const paymentsUrl =
    `${base}/accounts/${request.destination}/payments` +
    `?order=desc&limit=${options.limit || 50}`;
  const page = await fetchJson(fetchImpl, paymentsUrl);
  if (!page) return { status: "account_not_found", network: options.network || "testnet" };

  const records = page._embedded.records;
  for (const payment of records) {
    if (!paymentMatches(payment, request)) continue;
    if (request.memo) {
      const tx = await fetchJson(fetchImpl, payment._links.transaction.href);
      if (!tx || tx.memo !== request.memo) continue;
      return {
        status: "paid",
        network: options.network || "testnet",
        transactionHash: tx.hash,
        ledger: tx.ledger,
        createdAt: tx.created_at,
        from: payment.from,
        amount: payment.amount,
      };
    }
    return {
      status: "paid",
      network: options.network || "testnet",
      transactionHash: payment.transaction_hash,
      createdAt: payment.created_at,
      from: payment.from,
      amount: payment.amount,
    };
  }
  return { status: "waiting", network: options.network || "testnet", checked: records.length };
}

module.exports = { checkPaymentStatus, paymentMatches, NETWORKS };
