# OrbitPay Link

Payment request links for Stellar, with live payment status from Horizon.

A seller or freelancer fills in a destination address, an amount, an asset and a memo that works as an invoice id. OrbitPay Link builds a SEP-7 `web+stellar:pay` URI that any SEP-7 aware Stellar wallet can open with the payment prefilled. The page then polls Horizon, testnet by default, and flips to paid when a payment matching the destination, asset, amount and memo lands.

The payer always signs in their own wallet. This app holds no keys, connects no wallet and submits no transactions, it only reads public Horizon data.

## Who it is for

Small online sellers and freelancers who want to get paid in XLM or a Stellar stablecoin without asking the buyer to copy an address, an amount and a memo by hand, and without refreshing an explorer to check whether the money arrived.

## How to run

Requires Node.js 20 or newer. There are no dependencies to install.

```bash
npm test
npm start
```

Then open http://localhost:4173, create a payment link, and share it. Set `PORT` to change the port.

## How it works

- `src/strkey.js` validates Stellar account addresses locally, including the CRC16 checksum, so a typo in the destination is caught before a link is shared.
- `src/sep7.js` validates the request and builds or parses SEP-7 pay URIs, including issued assets such as USDC with their issuer.
- `src/horizon.js` reads recent payments for the destination account from Horizon and matches destination, asset, amount and transaction memo. Matching the memo is what tells two invoices of the same amount apart.
- `src/server.js` serves the page and two JSON endpoints, `POST /api/request` and `GET /api/status`.
- `public/index.html` is the single page UI. It polls the status endpoint every five seconds.

## Status and honest limits

Working today: link creation, address validation, live status checks against Stellar testnet and public Horizon, and a test suite covering the URI, validation and matching logic.

Not done yet: QR code rendering for the link, saved invoices, and a hosted deployment. Status checks look at the 50 most recent payments to the account, which is fine for a small seller and would need paging or streaming for a busy account.

## License

MIT

## Testnet proof

A live end-to-end run on Stellar testnet: a payment of 1 XLM with memo
`ORBITPAY-INV-001` to the demo seller account landed in ledger 6284698, and
OrbitPay Link's status check reported it as paid.

- Transaction: `6e352974eaae4a554c8d3257f3a5852847545f6684bf9fb0c2c6fd1d76cbdb6a`
- Explorer: https://stellar.expert/explorer/testnet/tx/6e352974eaae4a554c8d3257f3a5852847545f6684bf9fb0c2c6fd1d76cbdb6a
- Seller account: `GCBM6F7Q7NOOZ6JXCQ4CZFIK6ZJNWHUKSHG6XRFIU7FLCAQBCB4WCBKX`
