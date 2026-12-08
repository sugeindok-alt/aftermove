# Hosting Aftermove online (Fly.io)

One small server runs both the website and online play. Player accounts
(names, ratings, friends) are stored on a 1 GB disk attached to it.

## What it costs

Fly.io needs a payment card. An always-on small machine plus a 1 GB disk is
typically a few dollars a month — check https://fly.io/docs/about/pricing/
for current prices before you deploy.

## First deploy

Run these in PowerShell, in this folder.

1. Install the Fly command-line tool (official installer):

   ```powershell
   iwr https://fly.io/install.ps1 -useb | iex
   ```

   Close and reopen PowerShell afterwards so `fly` is found.

2. Create an account or log in (opens your browser):

   ```powershell
   fly auth signup
   ```

   Already have an account? Use `fly auth login` instead.

3. Pick a unique app name — it becomes your address, `https://NAME.fly.dev`.
   Replace `my-aftermove` below and in the first line of `fly.toml` (`app = "..."`).

   ```powershell
   fly apps create my-aftermove
   ```

4. Create the disk for player accounts (Stockholm region, 1 GB):

   ```powershell
   fly volumes create aftermove_data --region arn --size 1 --yes
   ```

5. Build and deploy (the build runs on Fly's servers, takes a few minutes):

   ```powershell
   fly deploy --ha=false
   ```

6. Open it:

   ```powershell
   fly apps open
   ```

Send friends the `https://NAME.fly.dev` link. Each of you picks a username on
the **Online** page, then add each other as friends.

## Later

| Task | Command |
| --- | --- |
| Publish changes | `fly deploy --ha=false` |
| See server logs | `fly logs` |
| Is it running? | `fly status` |
| Back up accounts | `fly ssh sftp get /data/users.json users-backup.json` |

## Good to know

- **Keep exactly one machine.** Live games are kept in the server's memory, so
  `--ha=false` matters. A restart or redeploy ends games in progress (accounts,
  ratings and friends are kept on the disk).
- **Accounts have no passwords.** Each browser gets a secret key. Clearing
  site data, or switching browser or device, means picking a new username.
- **Limits against abuse:** 8 connections and 5 new accounts per hour per
  network, 40 messages per 5 seconds per connection.
- Games and reviews are still saved in each player's own browser, as before.
- The "Max" engine is a 95 MB download per player, the first time they pick it.

## Other hosts

Anything that runs a Docker container with WebSockets and a persistent disk
works: build with the `Dockerfile`, expose port 8080, mount a disk at `/data`,
and set `TRUST_PROXY=1` when it sits behind a proxy.
