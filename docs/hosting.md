# Hosting

Everything runs on one small Linux server with [Docker](https://docs.docker.com/engine/install/). A server takes one church. To let anyone who signs in add another, put `CHURCHES=many` in `.env`. Each church sees only its own data.

## What you need

- A server with 2 GB of memory, Intel or ARM. Building the app on it, rather than downloading it, takes 4 GB. [Oracle has a free one](#a-free-server-from-oracle) that is big enough.
- A web address, such as `cards.mychurch.org`, pointed at the server.
- An email sender. Sign-in codes go by email, so nobody can sign in without one. Most have a free plan that is plenty. Some hosts, such as DigitalOcean, block the usual email ports, so ask your email sender for another, such as 2465 at Resend.

## A free server from Oracle

Oracle's free ARM server has far more room than this needs. Free limits change, so [check them](https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm) first.

1. Sign up for [Oracle Cloud](https://www.oracle.com/cloud/free/), and pick a home region near you. You cannot change it later.
2. Upgrade to **Pay As You Go**. What is free stays free, and Oracle takes back servers that look idle from accounts that have not upgraded.
3. Under Billing, add a budget of $1 with an email alert. It warns you but does not stop charges.
4. Create an instance with the newest Ubuntu LTS image and the shape `VM.Standard.A1.Flex`, with 2 OCPUs and 12 GB of memory. Give it a public IPv4 address, and save the SSH key. If there is no capacity, try another availability domain or try again later.
5. In the instance's subnet, open its security list and add an ingress rule from `0.0.0.0/0` for TCP ports `80,443`.
6. Point your web address at the public IP address, connect with `ssh ubuntu@your-ip-address`, and install Docker:

```sh
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
```

Log out and back in, then carry on below. **Set up [copies somewhere else](#copies-somewhere-else) too,** in case Oracle ever closes the account.

## Set it up

```sh
git clone https://github.com/bryantclark/church-crm && cd church-crm
scripts/setup.sh
docker compose up -d
```

Open your web address right away and sign in. Choose **Set up a new church**. Whoever does this first becomes the pastor.

## Load addresses

Address search, outings and automatic marking need the addresses around your church. They are free, from [Overture Maps](https://overturemaps.org). Give the west, south, east and north edges of the area:

```sh
docker compose run --rm addresses -84.35 39.65 -84.05 39.90
```

To find the edges, right-click two opposite corners on Google Maps. Each click shows north, then west.

## Backups

A copy is saved to `backups/` every night and kept for two weeks. The files hold everything, so only the server's root account can read them.

### Going back to a copy

```sh
docker compose stop app
docker compose exec db dropdb -U postgres --force church_cards
docker compose exec db createdb -U postgres church_cards
docker compose exec backup pg_restore -h db -U postgres -d church_cards /backups/2027-01-31.dump
docker compose up -d
```

### Copies somewhere else

A lost server takes its backups with it, so keep copies with another company. They are encrypted before they leave, sent within an hour of each backup, and gone within about a month. Any storage that works like Amazon S3 will do. [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) is free for 10 GB:

1. In Cloudflare, create an R2 bucket and leave it private.
2. Create an R2 API token that can read and write objects in that bucket only.
3. In `.env`, put your account ID and bucket name in `OFFSITE`, and the token's access key ID and secret in `OFFSITE_KEY_ID` and `OFFSITE_KEY`. Remove the `#` before `COMPOSE_PROFILES`.
4. Run `docker compose up -d`, wait a few minutes, and check that a copy is listed:

```sh
docker compose exec offsite restic snapshots
```

**Save the whole `.env` file in a password manager.** Without its `OFFSITE_PASSWORD`, nobody can open the copies.

### Moving to a new server

Get the code there as before, but put your old `.env` in the folder instead of running `scripts/setup.sh`. Bring back the backups, then start:

```sh
docker compose run --rm offsite 'restic restore latest --target /'
docker compose up -d
sudo ls backups
```

Then go back to the newest copy, as above.

## Updating

```sh
git pull
docker compose pull app || docker compose build app
docker compose up -d
```

If the database has to change, a copy is saved to `backups/` first. The app starts once the change is done.

## Google Calendar

Optional. Without it, people can still subscribe from Google, Apple or Outlook, but Google checks for changes only a few times a day.

1. In [Google Cloud](https://console.cloud.google.com), make a project and turn on the Google Calendar API.
2. Set up the consent screen, and add the scope `https://www.googleapis.com/auth/calendar.events`.
3. Make an OAuth client of type **Web application**, with the redirect address `https://your-address/calendar/google`.
4. Put its ID and secret in `.env`, then run `docker compose up -d`.

While the project is in Google's testing mode, only people you list can connect, and they have to reconnect every week. Google has to review the app before others can use it.

## Assistants

A pastor turns these on in Settings, which then shows the address to add in Claude. Nothing on the server needs changing.

## Phone apps

The website works on phones, and can be added to the home screen. It has to stay open during an outing. The phone app also marks houses with the screen off. Build it with [Expo](https://docs.expo.dev/build/introduction/):

```sh
cd app
EXPO_PUBLIC_SERVER=https://your-address npx eas-cli build
```

Leave out `EXPO_PUBLIC_SERVER` to have the app ask for the address.

## Maps

Street maps come from [OpenFreeMap](https://openfreemap.org), which is free and needs no account. To use another, put the address of its style in `.env` as `EXPO_PUBLIC_MAP_STYLE`, then run `docker compose build app` instead of `pull`. Set it for the phone app's build too.
