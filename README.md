# Scion · Best Times

A live leaderboard page for [Scion](https://wannesdetollenaere.itch.io/scion), styled like the in-game end screen. It reads the same Supabase leaderboard as the game, refreshes every 5 seconds, and briefly highlights new times in red.

The QR code in the bottom-right corner points to wherever the page is hosted. To pin it to a fixed address, put that address in `<meta name="site-url" content="">` in `index.html`.

## Publish on GitHub Pages

1. Create an empty public repository on GitHub, for example `scion-leaderboard`, without a README.
2. In this folder:
   ```
   git remote add origin https://github.com/<your-username>/scion-leaderboard.git
   git push -u origin main
   ```
3. On GitHub, open the repository's **Settings → Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, then select the branch **main** and the folder **/ (root)**, and click **Save**.
4. After a minute the site is live at `https://<your-username>.github.io/scion-leaderboard/`.

## Run locally

```
python -m http.server 8000
```
Then open http://localhost:8000.

## Credits

- Art and UI textures from Scion.
- Font: Almendra by Ana Sanfelippo, SIL Open Font License 1.1.
- QR encoder: QRCode for JavaScript by Kazuhiko Arase (MIT), as packaged in qrcode-terminal.
