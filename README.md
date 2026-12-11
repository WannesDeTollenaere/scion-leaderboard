# Scion · Best Times

A live leaderboard page for [Scion](https://wannesdetollenaere.itch.io/scion), styled like the in-game end screen. It reads the same Supabase leaderboard as the game, refreshes every 5 seconds, and briefly highlights new times in red.

The QR code in the bottom-right corner points to wherever the page is hosted. To pin it to a fixed address, put that address in `<meta name="site-url" content="">` in `index.html`.

## Display mode

`https://wannesdetollenaere.github.io/scion-leaderboard/display/` is a version for a TV or monitor: bigger text, 10 ranks per page (switching every 10 seconds), the QR code, and no itch.io button. After 30 seconds of leaderboard it plays a video, then the leaderboard animates back in, and so on. New times jump to their page and light up red.

Adding a video, either way works:

- **For every display:** put the file in the `display` folder as `video.mp4` and push it. GitHub allows files up to 100 MB. To play several videos in turn, list them in `videos` in `display/index.html`.
- **On one computer only:** open the display page, press **V** and pick a video file. It stays on that computer (also after a restart) and is used instead of the site's video. **Shift+V** removes it.

Without any video the leaderboard just stays up.

Settings at the top of `display/index.html`: `leaderboardSeconds` (30), `pageSeconds` (10), `rowsPerPage` (10), `videos` and `sound`.

Keys: **F** fullscreen, **N** skip to the next part, **V** / **Shift+V** choose or remove the video. Moving the mouse shows these; the cursor hides after 4 seconds. Browsers only play sound after someone has clicked or pressed a key on the page once, so press **F** after opening it; until then the video plays muted.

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
