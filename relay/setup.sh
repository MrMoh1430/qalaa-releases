#!/bin/bash
# Qalaa relay setup (وسيط قلعة). Paste this whole file into Oracle Cloud:
#   Create instance > Show advanced options > Management > "Paste cloud-init script".
# Ubuntu 22.04/24.04 (Ampere A1 or AMD micro, Always Free). It installs Node.js + Let's Encrypt, opens the
# needed ports in the server's own firewall, and runs the relay as a locked-down service.
# The relay starts by itself as soon as jed.qalaa.org points at this server (Cloudflare DNS, grey cloud).
set -euo pipefail
RELAY_HOST="jed.qalaa.org"
SRC="https://raw.githubusercontent.com/admin-qalaa/qalaa-releases/01494c85003bd76ce901f368258cb8ce99387258/relay/qalaa-relay.js"
SHA256="33a7da0f3088b60969513b66fd47917f893fd825a20239c5c3b1825bbc896a53"
CERT_EMAIL="admin@qalaa.org"

export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y nodejs certbot iptables-persistent unattended-upgrades curl
dpkg-reconfigure -f noninteractive unattended-upgrades || true

id qalaa-relay >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin qalaa-relay
install -d -o qalaa-relay -g qalaa-relay -m 700 /var/lib/qalaa-relay /etc/qalaa-relay
install -d -m 755 /opt/qalaa-relay

# relay code, only if it matches the expected fingerprint
curl -fsSL "$SRC" -o /tmp/qalaa-relay.js
echo "$SHA256  /tmp/qalaa-relay.js" | sha256sum -c -
install -m 644 /tmp/qalaa-relay.js /opt/qalaa-relay/qalaa-relay.js

# server firewall (Oracle images reject everything except SSH by default)
add() { iptables -C INPUT "$@" -j ACCEPT 2>/dev/null || iptables -I INPUT 5 "$@" -j ACCEPT; }
add -p tcp --dport 80
add -p tcp --dport 443
add -p udp --dport 443
add -p tcp --dport 20000:39999
add -p udp --dport 20000:39999
netfilter-persistent save

# certificate: copied where the relay's own user can read it (renewals copy it again)
mkdir -p /etc/letsencrypt/renewal-hooks/deploy
cat > /etc/letsencrypt/renewal-hooks/deploy/qalaa-relay.sh <<EOF
#!/bin/sh
install -o qalaa-relay -g qalaa-relay -m 600 /etc/letsencrypt/live/$RELAY_HOST/fullchain.pem /etc/qalaa-relay/fullchain.pem
install -o qalaa-relay -g qalaa-relay -m 600 /etc/letsencrypt/live/$RELAY_HOST/privkey.pem /etc/qalaa-relay/privkey.pem
EOF
chmod 755 /etc/letsencrypt/renewal-hooks/deploy/qalaa-relay.sh

# waits (every 2 minutes) until the DNS name points here, then gets the certificate and starts the relay
cat > /usr/local/bin/qalaa-relay-cert <<EOF
#!/bin/sh
until [ -s /etc/qalaa-relay/privkey.pem ]; do
  certbot certonly --standalone --non-interactive --agree-tos -m $CERT_EMAIL -d $RELAY_HOST && sh /etc/letsencrypt/renewal-hooks/deploy/qalaa-relay.sh && break
  sleep 120
done
systemctl start qalaa-relay
EOF
chmod 755 /usr/local/bin/qalaa-relay-cert

cat > /etc/systemd/system/qalaa-relay-cert.service <<EOF
[Unit]
Description=Qalaa relay certificate
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=/usr/local/bin/qalaa-relay-cert
[Install]
WantedBy=multi-user.target
EOF

cat > /etc/systemd/system/qalaa-relay.service <<EOF
[Unit]
Description=Qalaa relay
After=network-online.target
Wants=network-online.target
ConditionPathExists=/etc/qalaa-relay/privkey.pem
[Service]
User=qalaa-relay
Group=qalaa-relay
Environment=RELAY_HOST=$RELAY_HOST
Environment=TLS_CERT=/etc/qalaa-relay/fullchain.pem
Environment=TLS_KEY=/etc/qalaa-relay/privkey.pem
Environment=STATE_FILE=/var/lib/qalaa-relay/state.json
ExecStart=/usr/bin/node /opt/qalaa-relay/qalaa-relay.js
Restart=always
RestartSec=3
LimitNOFILE=65536
AmbientCapabilities=CAP_NET_BIND_SERVICE
CapabilityBoundingSet=CAP_NET_BIND_SERVICE
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
PrivateDevices=true
ProtectKernelTunables=true
ProtectKernelModules=true
ProtectControlGroups=true
RestrictSUIDSGID=true
LockPersonality=true
MemoryDenyWriteExecute=false
ReadWritePaths=/var/lib/qalaa-relay
ReadOnlyPaths=/etc/qalaa-relay
[Install]
WantedBy=multi-user.target
EOF

# bigger UDP buffers for game traffic
cat > /etc/sysctl.d/90-qalaa-relay.conf <<EOF
net.core.rmem_max=8388608
net.core.wmem_max=8388608
net.core.rmem_default=1048576
net.core.wmem_default=1048576
EOF
sysctl --system >/dev/null

systemctl daemon-reload
systemctl enable qalaa-relay qalaa-relay-cert
systemctl start --no-block qalaa-relay-cert
echo "Qalaa relay installed. It starts when $RELAY_HOST points to this server."
