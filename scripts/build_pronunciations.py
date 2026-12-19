"""Pack the pronunciation data that Read aloud uses into public/voice.

Usage: python scripts/build_pronunciations.py <source folder>

<source folder>/us and <source folder>/gb each hold
  <us|gb>_gold.json, <us|gb>_silver.json   from github.com/hexgrad/misaki (Apache 2.0)
  model.safetensors, config.json           from huggingface.co/PeterReid/graphemes_to_phonemes_en_<us|gb> (Apache 2.0)
<source folder>/cmu holds
  cmudict.dict                             from github.com/cmusphinx/cmudict (BSD), for names the others lack

Writes, for each:
  <us|gb>.txt   one word a line: word, tab, phonemes. Words said in more than
                one way list them as KIND=phonemes, with the usual one first.
                A blank line divides the checked words from the rest.
  <us|gb>.bin   the little model that guesses how a word not on the list is
                said: a line of JSON about its parts, then the parts as 16-bit floats.
"""

import json
import re
import sys
from pathlib import Path

import numpy as np

OUT = Path(__file__).resolve().parent.parent / "public" / "voice"


SOUNDS = dict(
    pair.split(":")
    for pair in "AA:ɑ AE:æ AO:ɔ AW:W AY:I EH:ɛ EY:A IH:ɪ IY:i OW:O OY:Y UH:ʊ UW:u B:b CH:ʧ D:d DH:ð F:f G:ɡ HH:h JH:ʤ K:k L:l M:m N:n NG:ŋ P:p R:ɹ S:s SH:ʃ T:t TH:θ V:v W:w Y:j Z:z ZH:ʒ".split()
)
VOWELS = "AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ"


def american(arpabet: str) -> str:
    """Carnegie Mellon's notation in Kokoro's letters."""
    said = ""
    for sound in arpabet.split():
        name, stress = sound.rstrip("012"), sound[-1] if sound[-1].isdigit() else ""
        said += {"1": "ˈ", "2": "ˌ"}.get(stress, "")
        if name == "AH":
            said += "ə" if stress == "0" else "ʌ"
        elif name == "ER":
            said += "əɹ" if stress == "0" else "ɜɹ"
        else:
            said += SOUNDS[name]
    # The soft t of "Betty", and the swallowed vowel of "Dalton".
    said = re.sub(rf"(?<=[{VOWELS}ɹ])t(?=[əiɪ])", "ɾ", said)
    return re.sub(r"(?<=[tdszvfkpbɡʃʒʧʤ])ə(?=[ln]$)", "ᵊ", said)


def british(said: str) -> str:
    """Roughly how the same word is said in southern England."""
    said = said.replace("ɾ", "t").replace("O", "Q").replace("æ", "a")
    for vowel, long in {"ɑɹ": "ɑː", "ɔɹ": "ɔː", "ɜɹ": "ɜː", "ɛɹ": "ɛː", "ɪɹ": "ɪə", "ʊɹ": "ʊə", "əɹ": "ə", "Iɹ": "Iə", "Wɹ": "Wə"}.items():
        said = re.sub(rf"{vowel}(?=[ˈˌ]?[{VOWELS}])", f"{long}ɹ", said)
        said = said.replace(vowel, long) if f"{long}ɹ" not in said else said
    said = re.sub(r"ɑ(?!ː)", "ɒ", said)
    said = re.sub(r"ɔ(?!ː)", "ɔː", said)
    said = re.sub(r"(?<=[ˈˌ])([iu])(?!ː)", r"\1ː", said)
    return said


def names(source: Path, region: str, known: set[str]) -> dict[str, str]:
    found = {}
    for line in (source / "cmu" / "cmudict.dict").read_text("utf8").splitlines():
        word, said = line.split("#")[0].strip().split(" ", 1)
        # "(2)" marks a second way of saying a word; the first is the usual one.
        if not re.fullmatch(r"[a-z][a-z'-]+", word) or word in known or word.endswith("'s") or word.endswith("s'"):
            continue
        # Plurals are worked out from the word itself.
        if word.endswith("s") and word[:-1] in known:
            continue
        found[word] = american(said) if region == "us" else british(american(said))
    return found


def words(source: Path, region: str) -> str:
    gold = json.loads((source / f"{region}_gold.json").read_text("utf8"))
    silver = json.loads((source / f"{region}_silver.json").read_text("utf8"))

    def line(word: str, said) -> str:
        if isinstance(said, dict):
            kinds = {kind: phonemes for kind, phonemes in said.items() if phonemes}
            said = "|".join([kinds.pop("DEFAULT"), *(f"{kind}={phonemes}" for kind, phonemes in kinds.items())])
        return f"{word}\t{said}"

    checked = [line(word, gold[word]) for word in sorted(gold)]
    others = names(source.parent, region, {word.lower() for word in [*gold, *silver]}) | silver
    rest = [line(word, others[word]) for word in sorted(others) if word not in gold]
    return "\n".join([*checked, "", *rest, ""])


def model(source: Path) -> bytes:
    raw = (source / "model.safetensors").read_bytes()
    size = int.from_bytes(raw[:8], "little")
    header = json.loads(raw[8 : 8 + size])
    config = json.loads((source / "config.json").read_text("utf8"))
    parts, body, offset = {}, [], 0
    for name, about in sorted(header.items()):
        # The word table is stored once and shared; its copies only repeat it.
        if name == "__metadata__" or name.endswith("coder.embed_tokens.weight") or name == "lm_head.weight":
            continue
        start, end = about["data_offsets"]
        assert about["dtype"] == "F32", name
        values = np.frombuffer(raw[8 + size + start : 8 + size + end], "<f4").astype("<f2")
        parts[name.removeprefix("model.")] = [offset, about["shape"]]
        body.append(values.tobytes())
        offset += values.size
    about = {"letters": config["grapheme_chars"], "phonemes": config["phoneme_chars"], "width": config["d_model"], "parts": parts}
    head = json.dumps(about, ensure_ascii=False, separators=(",", ":")).encode("utf8")
    # The numbers start on an even byte, as 16-bit arrays need.
    head += b" " * ((len(head) + 1) % 2) + b"\n"
    return head + b"".join(body)


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    OUT.mkdir(parents=True, exist_ok=True)
    for region in ("us", "gb"):
        (OUT / f"{region}.txt").write_text(words(folder / region, region), "utf8", newline="\n")
        (OUT / f"{region}.bin").write_bytes(model(folder / region))
        print(region, *(f"{path.name} {path.stat().st_size:,}" for path in sorted(OUT.glob(f"{region}.*"))))
