import { useEffect, useState, type RefObject } from "react";

/**
 * Small copies of covers, for pages that show many. A cover made for print is
 * tens of megabytes once it is opened, and a page of them can stall the app.
 */
const WIDTH = 480;
const AT_ONCE = 2;
/** Until there is a copy to show. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const made = new Map<string, string>();
const making = new Map<string, Promise<string>>();
const waiting: (() => void)[] = [];
let busy = 0;

async function shrink(url: string): Promise<string> {
  if (busy >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else busy += 1;
  try {
    const picture = await createImageBitmap(await (await fetch(url)).blob(), { resizeWidth: WIDTH, resizeQuality: "high" });
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    canvas.getContext("2d")!.drawImage(picture, 0, 0);
    picture.close();
    return URL.createObjectURL(await canvas.convertToBlob({ type: "image/webp", quality: 0.9 }));
  } catch {
    return url;
  } finally {
    // The next in line takes this one's turn.
    const next = waiting.shift();
    if (next) next();
    else busy -= 1;
  }
}

/** The address of the small copy. It is made once the picture is in view, or nearly. */
export function useSmallCover(url: string, picture: RefObject<HTMLImageElement | null>): string {
  const [, ready] = useState("");
  useEffect(() => {
    if (made.has(url)) return;
    let gone = false;
    const near = new IntersectionObserver((seen) => {
      if (!seen.some((item) => item.isIntersecting)) return;
      near.disconnect();
      if (!making.has(url)) making.set(url, shrink(url).then((small) => (made.set(url, small), making.delete(url), small)));
      void making.get(url)!.then((small) => !gone && ready(small));
    }, { rootMargin: "300px" });
    near.observe(picture.current!);
    return () => {
      gone = true;
      near.disconnect();
    };
  }, [url, picture]);
  return made.get(url) ?? BLANK;
}
