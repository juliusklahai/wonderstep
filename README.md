# WonderSteps

An offline-first learning adventure that takes children from recognising letters and numbers to reading sentences and solving maths problems, through play rather than quizzes. Pip, an original seed-sprout companion, guides every step.

This is **phase 1: the web app** (React, TypeScript, Vite, Phaser, installable PWA, GitHub Pages). It is built on a shared, data-driven content library and engine specification that the native Android app (phase 3) will read too.

## What is in it

- **Pip's picnic assessment**: a playful, adaptive starting check across 14 areas (letters, similar letters, vowels, sounds, blending, objects, spelling, numbers, counting, comparing, adding). It stops an area early after two misses, so it never feels like a test.
- **Adventure map with 9 worlds**: Alphabet Kingdom, Vowel Valley, Phonics Forest, Syllable Island, Word Village, Spelling Castle, Reading Adventure, Number Kingdom and Mathematics Mountain. Worlds and lessons open through demonstrated skills, never through points.
- **191 data-driven lessons across 40+ game types**, including treasure hunts, letter balloons, tracing, case matching, sound detective, vowel rescue, syllable clapping and trains, sound blocks, spelling puzzles, memory cards, missing letters, pronunciation, number fishing, fruit counting, addition baskets, take away, multiplication gardens, fair sharing, number trains, shapes, patterns, market shopping, clocks, place value, odd and even, word problems, sentence builder, story sequencing, read-along stories and mixed mastery challenges.
- **Interactive scene engine (Phaser)**: 14 illustrated environments (kitchen, classroom, market, farm, bedroom, playground, zoo, garden, under the sea, forest, supermarket, village, beach, space station). Every object is a separate sprite with its own id, touch circle, animation, spoken name and educational attributes. Positions are reshuffled every round. The same scene teaches vocabulary, phonics, counting and maths.
- **Adaptive mastery engine**: tracks every letter, sound, word, number and operation. Records accuracy, attempts, response time, hints, confusions, independent versus assisted answers and spread across sessions. Six states (not introduced, introduced, developing, practising, mastered, needs revision). Mastery needs 80%+ independent accuracy, at least 4 independent correct answers and at least 2 sessions. Fast taps are treated as possible guesses. Leitner-style spaced repetition brings skills back.
- **Mistake correction**: encouragement and another try, replay the instruction, a sound or visual hint, highlight, then a demonstration, and a similar question later in the lesson to check understanding.
- **Daily sessions** of 5, 10, 15 or 20 minutes: warm-up, revision, a new concept, an adventure, targeted practice (for example b and d confusion), a mastery check with hints held back, and a celebration with a treasure chest that always shows what is inside.
- **Rewards without manipulation**: XP, stars, gems, badges, certificates, a garden to decorate, Pip outfits and pet friends. No ads, no purchases, no leaderboards, no punishing streaks, and nothing earned is ever taken away.
- **Parent dashboard** behind a PIN: mastery by letter and area, independent versus assisted work, tricky skills and confusions, learning time, weekly progress, practical home-practice ideas (never diagnoses), lesson assignment, multiple child profiles, CSV/JSON export, and full data deletion.
- **Audio**: spoken instructions (adjustable speed), phoneme clips for all 42 sounds, word sound-out and blending, syllable playback, sound effects and calm generated music. Optional speech recognition (off by default; a miss is never marked wrong and a touch activity is offered instead; nothing is recorded).
- **Accessibility**: large targets, minimal text, reduced motion, high contrast, left-handed layout, and screen-reader labels.
- **Offline and private**: everything runs and saves on the device (IndexedDB). The service worker caches the whole app, art and audio after the first visit.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 232 automated tests
npm run build      # production build in dist/
npm run preview    # serve the build
```

To rebuild the content library or the phoneme clips:

```bash
node tools/build-content.mjs   # writes content/*.json
./tools/build-audio.sh         # needs espeak-ng and ffmpeg
```

## Deploy

Pushing to `main` runs `.github/workflows/deploy.yml`: type check, tests, build, then deploy to GitHub Pages. In the repository settings, set **Pages > Source** to **GitHub Actions** once. All asset paths are relative and navigation is in-app, so the build works on any sub-path.

## Project layout

```
content/            shared curriculum: letters, phonemes, words, scenes, stories, skills, worlds, lessons (JSON)
public/audio/       phoneme clips
src/content/        typed loaders for the content library
src/engine/         mastery, curriculum and session builder, assessment, question generators, rewards
src/game/           Phaser scene engine and arcade games
src/art/            original SVG illustrations and scene backdrops
src/audio/          narration, phonemes, sound effects, music
src/storage/        IndexedDB persistence
src/ui/             React screens, interactions, Pip
tests/              Vitest suites
tools/              content and audio build scripts
docs/               content spec and roadmap
```

See [docs/CONTENT_SPEC.md](docs/CONTENT_SPEC.md) for the data formats and [docs/ROADMAP.md](docs/ROADMAP.md) for what comes next.
