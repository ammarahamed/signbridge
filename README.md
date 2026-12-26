# SignBridge

Learn sign language for free, with a camera that shows you what to fix. Try it at https://mycocoon.life/signbridge/

![SignBridge](public/og.png)

Hold up an American sign and each finger lights up from red to green, with a short tip on what to change. Your video never leaves your device.

## What it teaches

| Language | Status |
| --- | --- |
| American Sign Language (ASL) | 26 letters, numbers 0 to 9, and 5 first words. The camera checks letters and numbers, on either hand. Words are watch and copy. |
| British Sign Language (BSL) | Early version. 26 letters and numbers 0 to 9, with an early two-hand camera check. Drawn from published charts, not yet checked by a Deaf signer. |
| Indian Sign Language (ISL) | Early version. 26 letters and numbers 0 to 9, with an early two-hand camera check. Drawn from the ISLRTC chart, not yet checked by a Deaf signer. |
| Sri Lankan Sign Language | Not started |

Each of these is a separate language. A language keeps its "Early version" label until Deaf signers have checked every sign, so **if you sign, your help matters more than code**. See [CONTRIBUTING.md](CONTRIBUTING.md).

## What it can't do

SignBridge is an early project made by hearing people. It has been checked against recordings, not yet with Deaf signers. It covers hand shapes only, while much of a sign language is in the face, the body and the grammar. Please don't use it as an interpreter, or in place of a teacher.

## Run it

You need Node.js 20.9 or newer.

```bash
git clone https://github.com/ammarahamed/signbridge.git
cd signbridge
npm install
npm run dev
```

Open http://localhost:3000/signbridge

`npm run build` writes a static site to `out/`, served from `/signbridge`. To use another path, change `basePath` in `next.config.ts` and `BASE_PATH` in `src/lib/asset.ts`. Set `NEXT_PUBLIC_SITE_URL` to your address so page links and share cards are right.

Your build has no analytics or ad tags. `npm run build:cocoon` is only for mycocoon.life and adds Cocoon's own.

## How it works

- `src/lib/signs/`: the languages, lessons and signs.
- `src/lib/scoring/level.ts`: how close a sign must be to pass. Everyone starts on Easy (65%) and can switch to Exact (85%).
- `src/lib/tracking.ts`: finds 21 points on each hand with MediaPipe, in the browser. The tracker is downloaded from Google and jsDelivr when the camera starts.
- `src/lib/scoring/`: `letter-model.ts` is a small neural network that names the letter. `coach.ts` scores each finger, picks the tip and decides when a sign passes. `pair-coach.ts` compares both hands with the drawn sign for British and Indian signs. `hands-coach.ts` tells the hands apart and picks which coach to use.
- `src/lib/hand/`: draws the 3D hand, bent to `hand-poses.json`.
- `src/lib/signs/two-handed.ts`: builds two-handed signs by saying how each hand is turned and where they touch.
- `training/`: the Python scripts that made the model and the hand poses.

### Retrain the letter model

Needs Python with `numpy` and `scikit-learn`, and the [ASL Now! dataset](https://huggingface.co/datasets/sid220/asl-now-fingerspelling), as one folder of JSON files per letter.

```bash
mkdir -p work && cd work
python ../training/load.py path/to/dataset d.npz
python ../training/final.py
cp letter-model.json ../src/lib/scoring/
cd .. && npx tsx training/check-scoring.ts work/fixture.json
```

The last step checks that right signs pass and wrong ones don't. To change how a hand is drawn, edit `training/touchups.py` and run it from the repo root, not the JSON.

## Licence

[Apache License 2.0](LICENSE). You can use, change and share it, including in paid products, as long as you keep the licence and the credits in [NOTICE](NOTICE) and [public/credits.txt](public/credits.txt). It comes with no warranty. The Cocoon name and logo are not included, so please give your version its own name and look.
