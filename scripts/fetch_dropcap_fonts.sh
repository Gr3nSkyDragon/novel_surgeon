#!/usr/bin/env bash
# Downloads the drop cap fonts (SIL Open Font License or Apache 2.0) from
# Google's official font repository, with each font's license file.
# Usage: bash scripts/fetch_dropcap_fonts.sh
# After adding a font, also run: python scripts/measure_dropcap_fonts.py
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=public/fonts/dropcaps
BASE=https://raw.githubusercontent.com/google/fonts/main
mkdir -p "$OUT/licenses"
while read -r id path license; do
  [ -z "$id" ] && continue
  url="$BASE/$(printf '%s' "$path" | sed 's/\[/%5B/g; s/\]/%5D/g; s/,/%2C/g')"
  curl -sfL -o "$OUT/$id.ttf" "$url"
  curl -sfL -o "$OUT/licenses/$id.txt" "$BASE/$license"
done <<'LIST'
cinzel-decorative ofl/cinzeldecorative/CinzelDecorative-Bold.ttf ofl/cinzeldecorative/OFL.txt
uncial-antiqua ofl/uncialantiqua/UncialAntiqua-Regular.ttf ofl/uncialantiqua/OFL.txt
medievalsharp ofl/medievalsharp/MedievalSharp.ttf ofl/medievalsharp/OFL.txt
almendra-display ofl/almendradisplay/AlmendraDisplay-Regular.ttf ofl/almendradisplay/OFL.txt
almendra ofl/almendra/Almendra-Regular.ttf ofl/almendra/OFL.txt
fondamento ofl/fondamento/Fondamento-Regular.ttf ofl/fondamento/OFL.txt
kings ofl/kings/Kings-Regular.ttf ofl/kings/OFL.txt
macondo-swash-caps ofl/macondoswashcaps/MacondoSwashCaps-Regular.ttf ofl/macondoswashcaps/OFL.txt
unifraktur-maguntia ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf ofl/unifrakturmaguntia/OFL.txt
unifraktur-cook ofl/unifrakturcook/UnifrakturCook-Bold.ttf ofl/unifrakturcook/OFL.txt
pirata-one ofl/pirataone/PirataOne-Regular.ttf ofl/pirataone/OFL.txt
grenze-gotisch ofl/grenzegotisch/GrenzeGotisch[wght].ttf ofl/grenzegotisch/OFL.txt
creepster ofl/creepster/Creepster-Regular.ttf ofl/creepster/OFL.txt
nosifer ofl/nosifer/Nosifer-Regular.ttf ofl/nosifer/OFL.txt
butcherman ofl/butcherman/Butcherman-Regular.ttf ofl/butcherman/OFL.txt
eater ofl/eater/Eater-Regular.ttf ofl/eater/OFL.txt
griffy ofl/griffy/Griffy-Regular.ttf ofl/griffy/OFL.txt
jolly-lodger ofl/jollylodger/JollyLodger-Regular.ttf ofl/jollylodger/OFL.txt
orbitron ofl/orbitron/Orbitron[wght].ttf ofl/orbitron/OFL.txt
audiowide ofl/audiowide/Audiowide-Regular.ttf ofl/audiowide/OFL.txt
michroma ofl/michroma/Michroma-Regular.ttf ofl/michroma/OFL.txt
oxanium ofl/oxanium/Oxanium[wght].ttf ofl/oxanium/OFL.txt
zen-dots ofl/zendots/ZenDots-Regular.ttf ofl/zendots/OFL.txt
great-vibes ofl/greatvibes/GreatVibes-Regular.ttf ofl/greatvibes/OFL.txt
pinyon-script ofl/pinyonscript/PinyonScript-Regular.ttf ofl/pinyonscript/OFL.txt
parisienne ofl/parisienne/Parisienne-Regular.ttf ofl/parisienne/OFL.txt
alex-brush ofl/alexbrush/AlexBrush-Regular.ttf ofl/alexbrush/OFL.txt
rouge-script ofl/rougescript/RougeScript-Regular.ttf ofl/rougescript/OFL.txt
special-elite apache/specialelite/SpecialElite-Regular.ttf apache/specialelite/LICENSE.txt
poiret-one ofl/poiretone/PoiretOne-Regular.ttf ofl/poiretone/OFL.txt
limelight ofl/limelight/Limelight-Regular.ttf ofl/limelight/OFL.txt
abril-fatface ofl/abrilfatface/AbrilFatface-Regular.ttf ofl/abrilfatface/OFL.txt
federo ofl/federo/Federo-Regular.ttf ofl/federo/OFL.txt
im-fell-english-sc ofl/imfellenglishsc/IMFeENsc28P.ttf ofl/imfellenglishsc/OFL.txt
im-fell-french-canon-sc ofl/imfellfrenchcanonsc/IMFeFCsc28P.ttf ofl/imfellfrenchcanonsc/OFL.txt
playfair-display-sc ofl/playfairdisplaysc/PlayfairDisplaySC-Bold.ttf ofl/playfairdisplaysc/OFL.txt
cinzel ofl/cinzel/Cinzel[wght].ttf ofl/cinzel/OFL.txt
sorts-mill-goudy ofl/sortsmillgoudy/SortsMillGoudy-Regular.ttf ofl/sortsmillgoudy/OFL.txt
bodoni-moda ofl/bodonimoda/BodoniModa[opsz,wght].ttf ofl/bodonimoda/OFL.txt
dm-serif-display ofl/dmserifdisplay/DMSerifDisplay-Regular.ttf ofl/dmserifdisplay/OFL.txt
libre-caslon-display ofl/librecaslondisplay/LibreCaslonDisplay-Regular.ttf ofl/librecaslondisplay/OFL.txt
gloock ofl/gloock/Gloock-Regular.ttf ofl/gloock/OFL.txt
della-respira ofl/dellarespira/DellaRespira-Regular.ttf ofl/dellarespira/OFL.txt
rye ofl/rye/Rye-Regular.ttf ofl/rye/OFL.txt
smokum apache/smokum/Smokum-Regular.ttf apache/smokum/LICENSE.txt
ewert ofl/ewert/Ewert-Regular.ttf ofl/ewert/OFL.txt
sancreek ofl/sancreek/Sancreek-Regular.ttf ofl/sancreek/OFL.txt
holtwood-one-sc ofl/holtwoodonesc/HoltwoodOneSC-Regular.ttf ofl/holtwoodonesc/OFL.txt
henny-penny ofl/hennypenny/HennyPenny-Regular.ttf ofl/hennypenny/OFL.txt
mystery-quest ofl/mysteryquest/MysteryQuest-Regular.ttf ofl/mysteryquest/OFL.txt
fascinate ofl/fascinate/Fascinate-Regular.ttf ofl/fascinate/OFL.txt
monoton ofl/monoton/Monoton-Regular.ttf ofl/monoton/OFL.txt
LIST
