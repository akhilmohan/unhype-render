# unhype renderer

Draws unhype's carousels (1080x1350 JPG) and reels (1080x1920 MP4) from the engine's render jobs, using HyperFrames.
No AI runs here: each job's text goes into fixed templates in `build.mjs`.

- Runs on GitHub Actions every hour at :40 (`.github/workflows/render.yml`), or by hand from the Actions tab.
- Needs a repository variable `ENGINE_URL` (the engine's address) and a secret `RENDER_KEY` (the engine's render key).
- On a laptop: install Node 22 and ffmpeg, then `npm install` and `ENGINE_URL=... RENDER_KEY=... node run.mjs`.
