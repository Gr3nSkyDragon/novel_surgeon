"""Writes altstore.json, the page AltStore reads to offer Apprentice.

    python altstore.py <app.ipa> <release tag> <altstore.json>

The version and permissions come out of the app itself: AltStore refuses an app
whose permissions differ from the ones listed.
"""
import json
import os
import plistlib
import re
import sys
import zipfile
from datetime import datetime, timezone

SITE = "https://novelsurgeon.com"
REPO = "https://github.com/Gr3nSkyDragon/novel_surgeon"


def source(ipa, tag):
    with zipfile.ZipFile(ipa) as z:
        name = next(n for n in z.namelist() if re.fullmatch(r"Payload/[^/]+\.app/Info\.plist", n))
        info = plistlib.loads(z.read(name))
    shots = ["scratchpad", "notes", "outline", "board", "write", "bible"]
    return {
        "name": "Novel Surgeon",
        "subtitle": "Apprentice, the phone app for Novel Surgeon.",
        "iconURL": f"{SITE}/images/apprentice-icon.png",
        "website": SITE,
        "tintColor": "#C4842D",
        "apps": [{
            "name": "Novel Surgeon Apprentice",
            "bundleIdentifier": info["CFBundleIdentifier"],
            "developerName": "Gr3nSkyDragon",
            "subtitle": "Catch notes and ideas for your book.",
            "localizedDescription": "A lite studio for catching notes and ideas away from your desk. "
            "Send them to Novel Surgeon on your computer over Wi-Fi.",
            "iconURL": f"{SITE}/images/apprentice-icon.png",
            "tintColor": "#C4842D",
            "category": "utilities",
            "screenshots": [
                {"imageURL": f"{SITE}/images/apprentice-{s}.webp", "width": 975, "height": 2000} for s in shots
            ],
            "versions": [{
                "version": info["CFBundleShortVersionString"],
                "buildVersion": info["CFBundleVersion"],
                "date": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "downloadURL": f"{REPO}/releases/download/{tag}/{os.path.basename(ipa)}",
                "size": os.path.getsize(ipa),
                "minOSVersion": info["MinimumOSVersion"],
            }],
            "appPermissions": {
                "entitlements": [],
                "privacy": {k: v for k, v in sorted(info.items()) if k.endswith("UsageDescription")},
            },
        }],
        "news": [],
    }


if __name__ == "__main__":
    ipa, tag, out = sys.argv[1:]
    with open(out, "w", encoding="utf-8") as f:
        json.dump(source(ipa, tag), f, indent=2, ensure_ascii=False)
