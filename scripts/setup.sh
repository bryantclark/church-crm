#!/bin/sh
# Asks a few questions, makes random passwords, and writes .env for Docker Compose.
set -e
cd "$(dirname "$0")/.."
[ ! -e .env ] || { echo '.env already exists. Its passwords match your database, so it was left alone.'; exit 1; }
ask() { printf '%s: ' "$1" >&2; read -r answer; echo "$answer"; }
quote() { printf "'%s'" "$(printf %s "$1" | sed "s/'/\\\\'/g")"; }
random() { openssl rand -hex 24; }

umask 077
cat > .env <<END
DOMAIN=$(ask 'Web address, such as cards.mychurch.org')
SMTP_URL=$(quote "$(ask 'Mail server, such as smtps://user:password@smtp.example.com')")
MAIL_FROM="Church Cards <$(ask 'Send email from, such as cards@mychurch.org')>"
SECRET=$(random)
POSTGRES_PASSWORD=$(random)
APP_PASSWORD=$(random)
AI_PASSWORD=$(random)
AUTH_PASSWORD=$(random)
# Change to many if other churches may use this server too.
CHURCHES=one
# Optional, for adding visits straight to Google Calendar. See docs/hosting.md.
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# Optional, for encrypted copies of the backups somewhere else. See docs/hosting.md.
# COMPOSE_PROFILES=offsite
OFFSITE=s3:https://ACCOUNT.r2.cloudflarestorage.com/BUCKET
OFFSITE_KEY_ID=
OFFSITE_KEY=
OFFSITE_PASSWORD=$(random)
END
echo 'Saved to .env. Now run: docker compose up -d'
