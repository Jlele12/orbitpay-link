"use strict";

// Minimal Stellar StrKey validation for account addresses (G...).
// A StrKey is base32(version byte || payload || crc16 checksum), no padding.
// Account addresses use version byte 0x30, which makes them start with "G".

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Decode(input) {
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of input) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) return null;
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

// CRC16-XModem, the checksum Stellar uses in StrKeys.
function crc16(buffer) {
  let crc = 0x0000;
  for (const byte of buffer) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc;
}

function isValidAccountAddress(address) {
  if (typeof address !== "string" || address.length !== 56) return false;
  if (!address.startsWith("G")) return false;
  const decoded = base32Decode(address);
  if (!decoded || decoded.length !== 35) return false;
  if (decoded[0] !== 0x30) return false;
  const payload = decoded.subarray(0, 33);
  const expected = crc16(payload);
  const actual = decoded.readUInt16LE(33);
  return expected === actual;
}

module.exports = { isValidAccountAddress, crc16, base32Decode };
