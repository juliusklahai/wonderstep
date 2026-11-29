#!/usr/bin/env bash
# Generates interim phoneme clips with espeak-ng phoneme input, so every
# sound is produced on its own with no added "uh" vowel. These are a stand-in:
# drop professionally recorded clips with the same file names into
# public/audio/phonemes/ and the app uses them with no code change.
set -euo pipefail
cd "$(dirname "$0")/.."
out=public/audio/phonemes
mkdir -p "$out"
tmp=$(mktemp -d)
declare -A P=(
  [a]="a::" [e]="E::" [i]="I::" [o]="0::" [u]="V::"
  [b]="b" [k]="k" [d]="d" [f]="f::" [g]="g" [h]="h" [j]="dZ" [l]="l::" [m]="m::" [n]="n::"
  [p]="p" [kw]="kw" [r]="r::" [s]="s::" [t]="t" [v]="v::" [w]="w" [ks]="ks" [y]="j" [z]="z::"
  [sh]="S::" [ch]="tS" [th]="T::" [wh]="w" [ng]="N::"
  [ai]="eI" [ee]="i::" [igh]="aI" [oa]="@U" [oo]="u::" [ar]="A::" [or]="O::" [ow]="aU" [er]="3::"
  [oi]="OI" [ue]="ju:" [air]="e@"
)
for id in "${!P[@]}"; do
  espeak-ng -v en-gb -s 120 -a 160 "[[${P[$id]}]]" -w "$tmp/$id.wav"
  ffmpeg -v error -y -i "$tmp/$id.wav" -af "silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse,apad=pad_dur=0.05" -ac 1 -ar 22050 -b:a 40k "$out/$id.mp3"
done
rm -rf "$tmp"
echo "wrote $(ls "$out" | wc -l) phoneme clips to $out"
