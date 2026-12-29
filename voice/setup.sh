#!/usr/bin/env bash
# Sets up the renderer's voices in one folder (cached by the workflow): a Python environment, the IIT Madras
# HQ Malayalam voices and the Kokoro English voices. Usage: bash voice/setup.sh "$HOME/voice"
set -euo pipefail
D="$1"
# The IIT Madras repository is over its Git LFS budget, so git must not fetch LFS files (we download the two we need).
export GIT_LFS_SKIP_SMUDGE=1
IITM_COMMIT=fc73f124b358bc5db6e62be0b968c36ede212c35   # smtiitm/Fastspeech2_HS, branch New-Models
mkdir -p "$D"
python -m venv "$D/py"
"$D/py/bin/pip" install -q --upgrade pip
"$D/py/bin/pip" install -q torch==2.5.1 torchaudio==2.5.1 --index-url https://download.pytorch.org/whl/cpu
"$D/py/bin/pip" install -q -r voice/requirements.txt

# IIT Madras FastSpeech2 HQ (CC BY 4.0): only the Malayalam parts. The two model files are stored with Git LFS,
# so they come from GitHub's media host and are checked against the hashes in the repository.
rm -rf "$D/iitm"
git clone -q --depth 1 --filter=blob:none --sparse -b New-Models https://github.com/smtiitm/Fastspeech2_HS.git "$D/iitm"
cd "$D/iitm"
[ "$(git rev-parse HEAD)" = "$IITM_COMMIT" ] || echo "note: New-Models has moved on from $IITM_COMMIT"
git sparse-checkout set hifigan malayalam_latest vocoder/male/malayalam_latest vocoder/female/malayalam_latest phone_dict numToText charmap tmp
for g in male female; do
  f="malayalam_latest/$g/model/model.pth"
  want=$(sed -n 's/^oid sha256://p' "$f")
  curl -fsSL -o "$f.part" "https://media.githubusercontent.com/media/smtiitm/Fastspeech2_HS/$IITM_COMMIT/$f"
  [ "$(sha256sum "$f.part" | cut -d' ' -f1)" = "$want" ] || { echo "hash mismatch for $f"; exit 1; }
  mv "$f.part" "$f"
done
cd - >/dev/null

# Kokoro (Apache-2.0), ONNX build.
mkdir -p "$D/kokoro"
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  curl -fsSL -o "$D/kokoro/$f" "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/$f"
done
touch "$D/READY"
echo "voices ready in $D"
