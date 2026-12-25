#!/usr/bin/env bash
set -Eeuo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
CERT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/bhojan-webhook-certs.XXXXXX")"

cleanup() {
  rm -rf "$CERT_DIR"
}
trap cleanup EXIT

command -v openssl >/dev/null 2>&1 || {
  echo "Error: OpenSSL is required."
  exit 1
}

openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout "$CERT_DIR/ca.key" \
  -out "$CERT_DIR/ca.crt" \
  -sha256 -days 1 \
  -subj "/CN=Bhojan Webhook Test CA" \
  -addext "basicConstraints=critical,CA:TRUE" \
  -addext "keyUsage=critical,keyCertSign,cRLSign"

openssl req -new -newkey rsa:2048 -nodes \
  -keyout "$CERT_DIR/server.key" \
  -out "$CERT_DIR/server.csr" \
  -subj "/CN=webhook.test"

cat > "$CERT_DIR/server.ext" <<'CERT'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:webhook.test
CERT

openssl x509 -req \
  -in "$CERT_DIR/server.csr" \
  -CA "$CERT_DIR/ca.crt" \
  -CAkey "$CERT_DIR/ca.key" \
  -CAcreateserial \
  -out "$CERT_DIR/server.crt" \
  -days 1 -sha256 \
  -extfile "$CERT_DIR/server.ext"

openssl verify -CAfile "$CERT_DIR/ca.crt" "$CERT_DIR/server.crt"

export BHOJAN_WEBHOOK_TEST_CERT_DIR="$CERT_DIR"
export NODE_EXTRA_CA_CERTS="$CERT_DIR/ca.crt"

cd "$API_DIR"
pnpm exec vitest run src/webhooks/
