// Writes the list AltStore reads to offer Apprentice and its updates:
//   node scripts/altstore.mjs <the .ipa> <release tag> > altstore.json
// A release carries it, so its address never changes:
//   https://github.com/Gr3nSkyDragon/novel_surgeon/releases/latest/download/altstore.json
import { readFileSync, statSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";

const [ipa, tag] = process.argv.slice(2);
const read = (path) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");
const project = read("../ios/App/App.xcodeproj/project.pbxproj");
const setting = (name) => new RegExp(`${name} = ([^;]+);`).exec(project)[1];
const plist = read("../ios/App/App/Info.plist");
// AltStore refuses an app that asks for something its list doesn't mention.
const privacy = Object.fromEntries([...plist.matchAll(/<key>(NS\w+UsageDescription)<\/key>\s*<string>([^<]*)<\/string>/g)].map(([, key, why]) => [key, why]));
const home = "https://github.com/Gr3nSkyDragon/novel_surgeon";

console.log(
  JSON.stringify(
    {
      name: "Novel Surgeon",
      website: home,
      apps: [
        {
          name: "Apprentice",
          bundleIdentifier: setting("PRODUCT_BUNDLE_IDENTIFIER"),
          developerName: "Gr3nSkyDragon",
          subtitle: "Novel Surgeon for your phone",
          localizedDescription: "Notes, writing, outlines and boards by touch or voice, sent to Novel Surgeon on your computer.",
          iconURL: "https://raw.githubusercontent.com/Gr3nSkyDragon/novel_surgeon/main/mobile/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png",
          category: "utilities",
          versions: [
            {
              version: setting("MARKETING_VERSION"),
              buildVersion: setting("CURRENT_PROJECT_VERSION"),
              date: new Date().toISOString(),
              downloadURL: `${home}/releases/download/${tag}/${basename(ipa)}`,
              size: statSync(ipa).size,
              minOSVersion: setting("IPHONEOS_DEPLOYMENT_TARGET"),
            },
          ],
          appPermissions: { entitlements: [], privacy },
        },
      ],
      news: [],
    },
    null,
    2,
  ),
);
