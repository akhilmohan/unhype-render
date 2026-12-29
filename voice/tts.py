"""Speaks the narration for one reel.

Reads a JSON list of segments [{"id": "s0", "text": "..."}] and writes one 48 kHz mono WAV per segment into
the output folder, then prints {"id": seconds, ...} as JSON on the last line.

English uses Kokoro (Apache-2.0). Malayalam uses the IIT Madras FastSpeech2 HQ voices ("malayalam_latest",
CC BY 4.0, credit IIT Madras), with their own HiFi-GAN vocoders.
"""
import argparse, json, os, re, sys, time
import numpy as np
import soundfile as sf

RATE = 48000
ap = argparse.ArgumentParser()
ap.add_argument("--lang", required=True)
ap.add_argument("--gender", required=True, choices=["male", "female"])
ap.add_argument("--segments", required=True)
ap.add_argument("--out", required=True)
ap.add_argument("--iitm", default=os.environ.get("IITM_DIR", ""))
ap.add_argument("--kokoro", default=os.environ.get("KOKORO_DIR", ""))
a = ap.parse_args()
segments = json.load(open(a.segments, encoding="utf-8"))
os.makedirs(a.out, exist_ok=True)
gap = np.zeros(int(RATE * 0.22), dtype=np.float32)


def resample(x, sr):
    if sr == RATE:
        return x.astype(np.float32)
    n = int(round(len(x) * RATE / sr))
    return np.interp(np.linspace(0, len(x) - 1, n), np.arange(len(x)), x).astype(np.float32)


if a.lang == "English":
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(a.kokoro, "kokoro-v1.0.onnx"), os.path.join(a.kokoro, "voices-v1.0.bin"))
    voice = "am_michael" if a.gender == "male" else "af_heart"

    def speak(text):
        samples, sr = k.create(text, voice=voice, speed=1.0, lang="en-us")
        return resample(np.asarray(samples), sr)

elif a.lang == "Malayalam":
    sys.path.insert(0, a.iitm)
    sys.path.insert(0, os.path.join(a.iitm, "hifigan"))
    os.chdir(a.iitm)  # the IIT Madras code uses paths relative to its own folder
    import torch
    from env import AttrDict
    from models import Generator
    from meldataset import MAX_WAV_VALUE
    from text_preprocess_for_inference import TTSDurAlignPreprocessor
    from NumberToText import NumberDictionary
    import inference as iitm

    lang = "malayalam_latest"
    h = AttrDict(json.load(open(f"vocoder/{a.gender}/{lang}/config.json")))
    vocoder = Generator(h)
    vocoder.load_state_dict(torch.load(f"vocoder/{a.gender}/{lang}/generator", "cpu", weights_only=False)["generator"])
    vocoder.eval(); vocoder.remove_weight_norm()
    model = iitm.load_fastspeech2_model(lang, a.gender, "cpu")
    pre = TTSDurAlignPreprocessor()
    numbers = NumberDictionary()
    CHILLU = {"\u0d7b": "\u0d28", "\u0d7c": "\u0d30", "\u0d7d": "\u0d32", "\u0d7e": "\u0d33", "\u0d7a": "\u0d23"}

    def prepare(text):
        text = re.sub(r"(?<=\d),(?=\d{2,3}\b)", "", text)  # 47,000 -> 47000
        text = re.sub(r"\d+(?:\.\d+)?", lambda m: " " + numbers.num2text(m.group(0), "malayalam") + " ", text)
        for x, y in CHILLU.items():
            text = text.replace(x, y + "\u0d4d\u200d")
        return re.sub(r"\s+", " ", text).strip()

    def speak(text):
        out = []
        with torch.inference_mode():
            for sentence in [s for s in re.split(r"(?<=[.?!])\s+", prepare(text)) if s.strip()]:
                phones, _ = pre.preprocess(sentence, lang, a.gender)
                mel = model(" ".join(phones), decode_conf={"alpha": 1.0})["feat_gen_denorm"].T.unsqueeze(0) * 2.3262
                y = vocoder(mel).squeeze().numpy().astype(np.float32)
                out += [resample(y, iitm.SAMPLING_RATE), gap]
        return np.concatenate(out) if out else gap
else:
    sys.exit(f"no voice for {a.lang}")

took = time.time()
lengths = {}
for seg in segments:
    audio = speak(seg["text"])
    peak = float(np.abs(audio).max()) or 1.0
    audio = audio / peak * 0.9  # the IIT Madras voices come out quiet; the mix normalises loudness later
    sf.write(os.path.join(a.out, seg["id"] + ".wav"), audio, RATE, subtype="PCM_16")
    lengths[seg["id"]] = round(len(audio) / RATE, 3)
print(f"spoke {len(segments)} segments in {time.time() - took:.1f}s", file=sys.stderr)
print(json.dumps(lengths))
