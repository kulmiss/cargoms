# The backup box: PostgreSQL tools (pg_dump, pg_restore) + rclone.
# rclone copies the daily backup to cloud storage (Cloudflare R2, Amazon S3, ...), so a copy
# lives outside this server. See "Second copy" in docs/GOING-LIVE.md.
FROM rclone/rclone:1.68 AS rclone
FROM postgres:16
COPY --from=rclone /usr/local/bin/rclone /usr/local/bin/rclone
# Trusted certificates, so rclone can talk to the cloud over https.
COPY --from=rclone /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
ENV SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt
# An empty settings file: all rclone settings come from .env (see docker-compose.yml).
RUN mkdir -p /root/.config/rclone && touch /root/.config/rclone/rclone.conf
# gpg locks the backup files with a password (BACKUP_PASSWORD). The postgres image has it already; this makes sure.
RUN command -v gpg >/dev/null || (apt-get update && apt-get install -y --no-install-recommends gnupg && rm -rf /var/lib/apt/lists/*)
# 7zip makes the zip file of the button "Make a backup file", with a real password lock (AES-256).
# git only reads which version of the code is running.
RUN apt-get update && apt-get install -y --no-install-recommends 7zip git && rm -rf /var/lib/apt/lists/*
