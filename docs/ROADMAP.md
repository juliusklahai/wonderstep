# Roadmap

## Phase 1: web app (this release)
Done: everything in the README. Known limits:
- Phoneme clips are synthetic (espeak-ng phoneme mode, so no added vowel). Replace them with professional recordings using the same file names in `public/audio/phonemes/`.
- Narration uses the device's text-to-speech voice. Recorded narration can be added later.
- Tracing checks shape coverage, not stroke order.
- Speech recognition depends on the browser (Chrome and Edge support it; it may use the browser's online service).

## Phase 2: more content on the same engine
- Recorded narration and phonics audio, including West African English voices.
- More stories featuring African children, families and communities, more words per category, consonant blends and vowel team lessons, money with Leone coins, measurement and time to the half hour.
- Stroke-order tracing data for all letters and digits.
- Downloadable lesson packs with resumable downloads.

## Phase 3: native Android (Kotlin, Jetpack Compose)
- Reads the same `content/*.json`, art and audio.
- Ports the engine rules in `docs/CONTENT_SPEC.md` with shared test fixtures.
- Scene rendering on a Compose Canvas layer, Room for local progress, lifecycle-aware audio, APK builds in CI.

## Phase 4: optional sync
- Supabase for parent sign-in, profiles, progress sync and curriculum updates, with row level security and no admin keys in the client.
