# Back up and restore Macronaut

Macronaut backs up its database without any setup:

- **Every night at 03:00** it saves a full copy and keeps the last 14. These are named `nightly-<date>T<time>Z.db`
- **Before an upgrade that changes the database** it saves a copy named `pre-upgrade-<date>T<time>Z.db`. If that copy fails, the upgrade doesn't run and the app stops. These are kept until you delete them

The times in the names are UTC. Every copy is checked before it gets its name, so a file named like this was good when it was written.

Backups hold everyone's food logs and sign-in data, and Macronaut doesn't encrypt them. Encrypt any copy you keep somewhere else.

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

A `pre-upgrade` backup is from before the database changed. If you restore it and start the new version, the app upgrades it again. To go back to the old version as well, do steps 1 to 4 above, then:

1. Run `git reflog` to find the commit you were on before `git pull`
2. Run `git checkout <commit>`
3. Run `docker compose up -d --build`

When you're ready to upgrade again, run `git checkout main` first.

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
   docker compose exec -T app tar -C /backups -cf - . |
     age -r age1yourpublickey |
     ssh you@nas.local "cat > macronaut-backups/$(date +%a).tar.age"
   ```

   Each copy holds all the backups. It's named after the day of the week, so there are seven and each is replaced a week later.

4. Run it once and check that a file turns up on `nas.local`:

   ```sh
   bash ~/copy-backups.sh
   ```

5. Run `crontab -e` and add this line, which runs it at 04:30 every day in the box's time zone. If that's not the app's time zone, pick a time when the app's 03:00 backup has finished:

   ```
   30 4 * * * bash $HOME/copy-backups.sh
   ```

Macronaut doesn't know about these copies, so it can't tell you if they stop. Look at the dates on `nas.local` now and then.

### Restore from one of these copies

1. On your own computer, fetch a copy and open it:

   ```sh
   scp you@nas.local:macronaut-backups/Sat.tar.age .
   mkdir restored
   age -d -i macronaut-key.txt Sat.tar.age | tar -C restored -xf -
   ```

2. Send the backup you want to the box. On a new box, [install Macronaut](install.md) first:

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
