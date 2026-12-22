#!/usr/bin/env bash
# One-time: create a self-signed code-signing identity "Azure Live for Codex Local Signing" in the
# login keychain and trust it for code signing (macOS asks for your password). Builds signed with a
# fixed identity keep their microphone / camera / Screen Recording grants across rebuilds.
# Undo: delete the certificate in Keychain Access.
set -euo pipefail
NAME="Azure Live for Codex Local Signing"
if security find-identity -v -p codesigning | grep -q "$NAME"; then echo "already set up: $NAME"; exit 0; fi
D=$(mktemp -d); trap 'rm -rf "$D"' EXIT; cd "$D"
openssl req -x509 -newkey rsa:2048 -keyout key.pem -out cert.pem -days 3650 -nodes -subj "/CN=$NAME" \
  -addext "basicConstraints=critical,CA:false" -addext "keyUsage=critical,digitalSignature" -addext "extendedKeyUsage=critical,codeSigning" 2>/dev/null
P=$(openssl rand -hex 12)
openssl pkcs12 -export -legacy -out id.p12 -inkey key.pem -in cert.pem -passout "pass:$P" 2>/dev/null || openssl pkcs12 -export -out id.p12 -inkey key.pem -in cert.pem -passout "pass:$P"
security import id.p12 -k ~/Library/Keychains/login.keychain-db -P "$P" -T /usr/bin/codesign >/dev/null
security add-trusted-cert -r trustRoot -p codeSign -k ~/Library/Keychains/login.keychain-db cert.pem
security find-identity -v -p codesigning | grep "$NAME"
