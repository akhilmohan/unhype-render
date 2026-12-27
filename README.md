# unhype renderer

Draws unhype's carousels (1080x1350 JPG) and reels (1080x1920 MP4) from the engine's render jobs, using HyperFrames.
No AI runs here: each job's text goes into fixed templates in `build.mjs`.

- Runs on GitHub Actions every hour at :40 (`.github/workflows/render.yml`), or by hand from the Actions tab.
- Needs no stored secret: the workflow signs in to the engine with GitHub's own workflow token, which the engine accepts only from this repo's `main` branch. The engine's address is set in `.github/workflows/render.yml`.
- On a laptop: install Node 22 and ffmpeg, then `npm install` and `ENGINE_URL=... RENDER_KEY=... node run.mjs` (the render key stays on your laptop).
