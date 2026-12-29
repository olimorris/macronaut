# Back up and restore Macronaut

Macronaut backs up its database without any setup:

- **Every night at 03:00** it saves a full copy and keeps the last 14. These are named `nightly-<date>T<time>Z.db`
- **Before an upgrade that changes the database** it saves a copy named `pre-upgrade-<date>T<time>Z.db`. If that copy fails, the upgrade doesn't run and the app stops. These are kept until you delete them

The times in the names are UTC. Every copy is checked before it gets its name, so a file named like this was good when it was written.

Backups hold everyone's food logs and sign-in data, and Macronaut doesn't encrypt them. Encrypt any copy you keep somewhere else.

Backups hold only the database, so [keep your settings](#keep-your-settings-too) as well.

By default they're on the same box as the database. That covers a bad upgrade or a deleted log, but not a dead disk, so [copy them off the box](#copy-backups-off-the-box) too.

Run all the `docker compose` commands below from the folder you cloned Macronaut into.

## Check they're working

List the backups:

```sh
docker compose exec app ls -l /backups
```

`next-nightly-due.txt` is how the app knows if it missed a night. Leave it there.

A backup that fails, or is missed because the app wasn't running, puts an error in the log:

```sh
docker compose logs app | grep -i backup
```

A missed backup is reported when the app next starts. It isn't made up: the next one runs at the usual time.

Docker keeps about 30 MB of log for each container, and the log starts again when an upgrade replaces the container. So an old backup error may be gone: check the dates in the list of backups too.

To delete a pre-upgrade backup you no longer need:

```sh
docker compose exec app rm /backups/pre-upgrade-2026-12-26T101500Z.db
```

## Change the time zone

03:00 is in UTC unless you set your time zone in `.env`:

```sh
TZ=Europe/London
```

Then run `docker compose up -d`.

## Keep backups in another folder

By default backups are on their own Docker volume. To put them in a folder on the box instead, such as one on a second disk:

1. Make the folder. The app runs as user 1000, so that user has to own it:

   ```sh
   sudo install -d -o 1000 -g 1000 -m 700 /srv/macronaut-backups
   ```

2. Copy over the backups you already have:

   ```sh
   docker compose exec -T app tar -C /backups -cf - . | sudo tar -C /srv/macronaut-backups -xf -
   ```

3. In `.env`, set the full path:

   ```sh
   BACKUPS_PATH=/srv/macronaut-backups
   ```

4. Run `docker compose up -d`
5. Run `docker compose logs app`. If the app can't write to the folder, it says so when it starts

## Restore a backup

This replaces everything in the database with what's in the backup. Anything logged since then is lost.

**An older backup also undoes security changes made since it.** Old passwords work again, ended sessions, connections, keys and weight codes can come back, and so can removed people. Two-factor sign-in goes back to how it was too. Once you've restored:

- [Remove](people.md#remove-someone) anyone you'd removed, again
- For anyone who'd changed their password, or had a device or key that shouldn't get back in, run `docker compose exec app node scripts/reset-password.ts <username>`. It sets a new password, signs them out everywhere and ends all their connections, keys and weight codes. See [Forgotten password](locked-out.md#forgotten-password)
- To end things without changing a password, each person does it in Settings. **Sign out of all devices** ends sessions only. Connections, keys and weight codes are ended under **Connections**

1. Stop the app:

   ```sh
   docker compose stop app
   ```

2. List the backups and pick one:

   ```sh
   docker compose run --rm --no-deps app ls -l /backups
   ```

3. Keep a copy of the current database, in case you picked the wrong backup:

   ```sh
   docker compose run --rm --no-deps app sh -c 'mkdir -p /data/before-restore && cp /data/macronaut.db* /data/before-restore/'
   ```

   If there's no database to copy, this fails and you can carry on.

4. Put the backup in place. Change the name on the first line to the one you picked:

   ```sh
   BACKUP=nightly-2026-12-26T030000Z.db
   docker compose run --rm --no-deps app sh -c "cp /backups/$BACKUP /data/restoring.db && rm -f /data/macronaut.db-wal /data/macronaut.db-shm /data/macronaut.db-journal && mv /data/restoring.db /data/macronaut.db"
   ```

   This also removes any `-wal`, `-shm` and `-journal` files left next to the old database. They hold changes to the old database, and SQLite could apply them to the restored one and damage it.

5. Start the app, then [check it's running](install.md#check-its-running):

   ```sh
   docker compose up -d
   ```

6. Open Macronaut and check your data is there. Then delete the copy from step 3:

   ```sh
   docker compose exec app rm -r /data/before-restore
   ```

### Undo an upgrade

Going back to an older version doesn't undo the changes an upgrade made to the database. You also have to restore the `pre-upgrade` backup, which is from before the database changed. If you restore it and start the new version, the app upgrades it again.

If you built the old version from source, or it's from before 1.0.0, [go back to a commit](#if-you-built-it-from-source) instead.

1. Find the version you were on. If `MACRONAUT_VERSION` was set to a full version before the upgrade, it's that. If not, run:

   ```sh
   git reflog --date=iso
   ```

   Find the `pull` line from when you upgraded. The line below it starts with the commit you were on before. Use that commit here:

   ```sh
   git show <commit>:package.json | grep '"version"'
   ```

   This prints the newest release at that commit, such as `1.0.0`. If it's lower than `1.0.0`, [go back to a commit](#if-you-built-it-from-source)

2. Do steps 1 to 4 of [Restore a backup](#restore-a-backup), and pick the `pre-upgrade` backup from that upgrade. If the upgrade didn't make one, it didn't change the database, so only do step 1
3. In `.env`, set the old version:

   ```sh
   MACRONAUT_VERSION=1.0.0
   ```

4. Download it:

   ```sh
   docker compose pull app
   ```

   If this fails, stop here and don't start the app. Docker could build the newer code in the folder under the old version's name, and that would upgrade the database again. Check the version is on the [releases page](https://github.com/olimorris/macronaut/releases), then repeat this step

5. Start it, then [check it's running](install.md#check-its-running):

   ```sh
   docker compose up -d
   ```

6. Open Macronaut and check your data is there. If you restored a backup, delete the copy you made, as in step 6 of [Restore a backup](#restore-a-backup)

You stay on that version until you change it. When you're ready to upgrade again, remove `MACRONAUT_VERSION` from `.env` or change it to a newer version, then [upgrade](install.md#upgrade).

#### If you built it from source

1. Do step 2 above
2. Run `git reflog --date=iso` and find the `pull` line from when you upgraded. The line below it starts with the commit you were on before
3. Run `git checkout <commit>`
4. Run `docker compose up -d --build`
5. Do step 6 above

When you're ready to upgrade again, run `git checkout main` first.

## Keep your settings too

Backups hold only the database. Also keep your own copy of these, from the Macronaut folder:

- `.env`, your settings
- `certs/`, if you use a [Cloudflare Origin Certificate](install.md#cloudflare-origin-certificate)
- any compose file you made, such as `compose.traefik.yaml` for [Traefik](install.md#with-traefik)

`.env` holds secrets, such as your mail password, and `certs/origin.key` is a private key. Protect any copy: encrypt it, or keep it in your password manager. Don't paste them into an AI agent.

## Copy backups off the box

This example encrypts the backups with [age](https://github.com/FiloSottile/age) and sends them over SSH to another machine, `nas.local`, every night. You need `age` on the box and on your own computer, and an SSH key that lets the box sign in to `nas.local` without a password.

1. On your own computer, not the box, make a key:

   ```sh
   age-keygen -o macronaut-key.txt
   ```

   It prints a public key starting with `age1`. Keep `macronaut-key.txt` somewhere safe, such as your password manager. Without it you can't open the copies. It's secret, so don't paste it into an AI agent.

2. On `nas.local`, make a folder for them in your home folder:

   ```sh
   mkdir -p ~/macronaut-backups
   ```

3. On the box, save this as `~/copy-backups.sh`. Put in your own public key, SSH address and Macronaut folder:

   ```sh
   #!/bin/bash
   set -euo pipefail
   cd ~/macronaut
   copy=$(mktemp ~/macronaut-copy.XXXXXX)
   trap 'rm -f "$copy"' EXIT
   docker compose exec -T app tar -C /backups -cf - . |
     age -r age1yourpublickey > "$copy"
   ssh you@nas.local "cat > macronaut-backups/partial.tar.age" < "$copy"
   ssh you@nas.local "mv macronaut-backups/partial.tar.age macronaut-backups/$(date +%a).tar.age"
   ```

   Each copy holds all the backups. It's named after the day of the week, so there are seven and each is replaced a week later.

   The script makes the encrypted copy in your home folder before sending it, then deletes it, so the box needs that much free space. On `nas.local` it arrives as `partial.tar.age` and only gets the day's name once all of it is there. A failed send can leave `partial.tar.age` behind, and the next run writes over it.

   If you set up an earlier version of this script, one that sends straight to the day's file, replace it with this one. The old one empties that day's copy before the new one arrives, so a failed run or a dropped connection can leave an empty or cut-off copy in its place.

4. Run it once and check that a file turns up on `nas.local`:

   ```sh
   bash ~/copy-backups.sh
   ```

5. Run `crontab -e` and add this line, which runs it at 04:30 every day in the box's time zone. If that's not the app's time zone, pick a time when the app's 03:00 backup has finished:

   ```
   30 4 * * * bash $HOME/copy-backups.sh
   ```

Macronaut doesn't know about these copies, so it can't tell you if they stop. Now and then, check their dates and sizes:

```sh
ssh you@nas.local ls -l macronaut-backups
```

A copy that's much smaller than the ones before it may be damaged.

### Restore from one of these copies

1. On your own computer, fetch a copy and open it:

   ```sh
   scp you@nas.local:macronaut-backups/Sat.tar.age .
   mkdir restored
   age -d -i macronaut-key.txt Sat.tar.age | tar -C restored -xf -
   ```

2. Send the backup you want to the box. On a new box, first do step 1 of [Move to another server](#move-to-another-server), put your copy of [your settings](#keep-your-settings-too) in the Macronaut folder (or [set them up again](install.md#get-it)), then do steps 5 to 7. Don't create an admin account, because the restore replaces it:

   ```sh
   scp restored/nightly-2026-12-26T030000Z.db you@your-box:macronaut/
   ```

3. On the box, in the Macronaut folder, put it with the other backups:

   ```sh
   BACKUP=nightly-2026-12-26T030000Z.db
   docker compose run --rm --no-deps -T app sh -c "cat > /backups/$BACKUP" < $BACKUP
   rm $BACKUP
   ```

4. Follow [Restore a backup](#restore-a-backup)
5. Delete the unencrypted `restored` folder from your computer

## Move to another server

The new server must run the same version of Macronaut as the old one, or a newer one, because an older one may not work with your database. This prints the old server's version:

```sh
docker compose exec app node -p "require('./package.json').version"
```

If the old server is gone, [restore from an off-site copy](#restore-from-one-of-these-copies) instead.

1. On the new server, [get the code](install.md#get-it). Don't start the app or create an admin account: the restore replaces the whole database, accounts included

2. On the old server, stop the app, so nothing more is logged. Then make a fresh copy of the database, which includes everything since last night's backup, and save it in the Macronaut folder:

   ```sh
   docker compose stop app
   rm -f move.db
   docker compose run --rm --no-deps app rm -f /backups/move.db &&
     docker compose run --rm --no-deps app node -e "new (require('better-sqlite3'))('/data/macronaut.db').exec(\"VACUUM INTO '/backups/move.db'\")" &&
     (umask 077; docker compose run --rm --no-deps -T app cat /backups/move.db > move.db) ||
     { rm -f move.db; echo "The copy failed. Don't go on until these commands work."; }
   ```

   These first remove any `move.db` left from an earlier try, so you can run them again. If making or saving the copy fails, they say so and leave no `move.db` in the Macronaut folder. Fix the error above that message, then run them all again.

   Don't copy `macronaut.db` yourself instead: recent changes can still be in `macronaut.db-wal`

3. Still on the old server, run `crontab -e` and remove the line for [the off-site script](#copy-backups-off-the-box), if you added it, so it can't write over your good copies

4. Copy `move.db` and [your settings](#keep-your-settings-too) into the Macronaut folder on the new server. Leave out any you don't have:

   ```sh
   scp -p move.db .env you@new-server:macronaut/
   scp -p compose.traefik.yaml you@new-server:macronaut/
   scp -rp certs you@new-server:macronaut/
   ```

   Then delete `move.db` from the old server's folder with `rm move.db`

5. On the new server, set up what your settings expect:

   - With `BACKUPS_PATH`, make the folder, owned by user 1000, as in step 1 of [Keep backups in another folder](#keep-backups-in-another-folder)
   - With `PROXY_NETWORK`, the network has to exist, with your proxy on it and set up for Macronaut. See [Your own proxy in Docker](install.md#your-own-proxy-in-docker)
   - With your own proxy, a tunnel or a firewall, set those up as for [a new install](install.md#get-it)
   - If `.env` sets `MACRONAUT_VERSION`, check it isn't older than the old server's version

6. Download the app:

   ```sh
   docker compose pull app
   ```

   If this fails, stop and fix it first. Otherwise Docker can build the code in the folder instead, without saying so. If you [build from source](install.md#build-from-source), run `docker compose build app` instead, and add `--build` to the command in step 5 of [Restore a backup](#restore-a-backup)

7. Point your DNS, tunnel or proxy at the new server

8. Do step 3 of [Restore from one of these copies](#restore-from-one-of-these-copies), with `BACKUP=move.db`

9. Follow [Restore a backup](#restore-a-backup) and pick `move.db`. There's no database on the new server yet, so step 3 fails and you can carry on, and there's nothing to delete in step 6. This copy is current, so you don't need to redo any security changes

10. Set up [the off-site script](#copy-backups-off-the-box) and its cron line again on the new server, if you used them. Once you're happy, delete the copy:

    ```sh
    docker compose exec app rm /backups/move.db
    ```

The older backups don't move with these steps, so keep the old server until you no longer need them.
