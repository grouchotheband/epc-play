# epc-play
interactive learnin'

This repo is the website for the interactive Exiting Plato's Cave visualizers. GitHub Pages turns it into a live site at **play.exitingplatoscave.com**. Anything pushed to the `main` branch shows up on the site a minute or two later.

## What's in here

```
index.html        The landing page. Lists every piece.
CNAME             Tells GitHub Pages to use play.exitingplatoscave.com.
epc/              The shared kit every piece uses.
  epc-kit.js      Drawing pieces (layered title, stars, planets, saucer, merkaba, lap dial...).
  epc-logo.png    The EPC logo.
  unbounded.woff2 The Unbounded font for titles.
  manifest.json   The EPC Asset Library list: every file, where it came from and its credit.
the-stack/        (example) One folder per piece.
  index.html      The piece itself.
```

`manifest.json` is here for reference. The big video and image files it lists stay in the EPC Asset Library. A piece copies in only the files it actually uses.

## How to add a piece

1. Make a folder named after the piece, all lowercase with dashes, for example `the-stack`.
2. Put the piece's page inside it as `index.html`. Copy in any images or video it needs.
3. In that page, load the shared kit with `<script src="../epc/epc-kit.js"></script>`. The `../` means "go up one folder", so it finds `epc` at the top.
4. Open the top-level `index.html` and add one line to the `PIECES` list, for example:
   `{ folder: 'the-stack', name: 'The Stack', blurb: 'What a billion dollars looks like.' },`
5. Push to `main`. The piece will be at `play.exitingplatoscave.com/the-stack/`.

## Rules for pieces

- Real material only. No AI-generated images or footage.
- Keep each file's credit line from `manifest.json` with the piece.
