# Scion · Best Times

A live leaderboard page for [Scion](https://wannesdetollenaere.itch.io/scion), styled like the in-game end screen. It reads the same Supabase leaderboard as the game, refreshes every 5 seconds, and briefly highlights new times in red.

The QR code in the bottom-right corner points to wherever the page is hosted. To pin it to a fixed address, put that address in `<meta name="site-url" content="">` in `index.html`.

## Display mode

`https://wannesdetollenaere.github.io/scion-leaderboard/display/` is a version for a TV or monitor: bigger text, 10 ranks per page (switching every 10 seconds), the QR code, and no itch.io button. After 30 seconds of leaderboard it plays a video, then the leaderboard animates back in, and so on. New times jump to their page and light up red.

`/display2/` is the same display without the video: the leaderboard stays up and keeps paging.

`/display3/` plays an animated logo moment instead of the video: a red brush stroke sweeps across, the Scion logo resolves out of a blur with embers rising around it, a tagline writes itself in underneath, and then the leaderboard animates back in. Settings at the top of `display3/index.html`: `logoSeconds` (10, minimum 6) and `taglines`, a list that rotates by one per break (`["One Path To Revenge"]`; an empty list shows the logo alone). With reduced motion turned on in the operating system, the logo and tagline simply fade in and out. The logo is `assets/logo.webp`, exported from the game's `UI_Scion_LogoTitle` texture.

Videos live in `display/videos/`. To add or swap one, put the file in that folder and list its name in `videos` in `display/index.html`; several names play in turn, one per break. GitHub allows files up to 100 MB. Without any video the leaderboard just stays up.

Settings at the top of `display/index.html`: `leaderboardSeconds` (30), `pageSeconds` (10), `rowsPerPage` (10), `videos` and `sound`.

Keys: **F** fullscreen, **N** skip to the next part. The cursor hides after 4 seconds without mouse movement. Browsers only play sound after someone has clicked or pressed a key on the page once, so press **F** after opening it; until then the video plays muted.

## Competition QR codes

`/qr/admin/` lets admins pick a run and show a QR code. The player scans it, lands on `/qr/?c=<code>` and saves their email (and optionally phone number) with that run.

One-time setup in the Supabase dashboard:

1. **SQL Editor** → New query → paste `supabase/competition.sql` → Run.
2. **Authentication → Users → Add user** for each admin (email + password, tick *Auto confirm*).
3. Make them admin in the SQL Editor:
   ```sql
   insert into public.competition_admins (user_id)
   select id from auth.users where email = 'admin@example.com';
   ```
4. **Authentication → Sign In / Providers**: turn off *Allow new users to sign up*.

Emails and phone numbers are only readable by admins (via the admin page's **Export contacts**). After the competition, clear them with `delete from public.competition_claims;`.

## Publish on GitHub Pages

1. Create an empty public repository on GitHub, for example `scion-leaderboard`, without a README.
2. In this folder:
   ```
   git remote add origin https://github.com/WannesDeTollenaere/scion-leaderboard.git
   git push -u origin main
   ```
3. On GitHub, open the repository's **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then select the branch **main** and the folder **/ (root)**, and click **Save**.
4. After a minute the site is live at `https://wannesdetollenaere.github.io/scion-leaderboard/`.

## Run locally

```
python -m http.server 8000
```
Then open http://localhost:8000.

## Credits

- Art and UI textures from Scion.
- Font: Almendra by Ana Sanfelippo, SIL Open Font License 1.1.
- QR encoder: QRCode for JavaScript by Kazuhiko Arase (MIT), as packaged in qrcode-terminal.
