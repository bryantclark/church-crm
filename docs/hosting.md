# Hosting

Everything runs on one small Linux server with [Docker](https://docs.docker.com/engine/install/). A server takes one church. To let anyone who signs in add another, put `CHURCHES=many` in `.env`. Each church sees only its own data.

## What you need

- A server with 2 GB of memory. The cheapest plan at most hosts is enough. Building the app on it, rather than downloading it, takes 4 GB.
- A web address, such as `cards.mychurch.org`, pointed at the server.
- An email sender. Sign-in codes go by email, so nobody can sign in without one. Most have a free plan that is plenty.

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

A copy is saved to `backups/` every night and kept for two weeks. **Copy that folder somewhere else as well,** since a lost server takes its backups with it. The files hold everything, so keep them somewhere private. Only the server's root account can read them, so copy them with `sudo`.

To go back to a copy:

```sh
docker compose stop app
docker compose exec db dropdb -U postgres --force church_cards
docker compose exec db createdb -U postgres church_cards
docker compose exec backup pg_restore -h db -U postgres -d church_cards /backups/2027-01-31.dump
docker compose up -d
```

On a new server, run `docker compose up -d` there first with your old `.env`, then do the same.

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
