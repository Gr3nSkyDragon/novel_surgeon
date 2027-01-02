import { t } from "../i18n";
import { escapeHtml, inlinesToHtml, type Inline } from "../model/markdown";
import { pictureClass, readPicture, type Picture } from "../model/pictures";
import { pictureUrl, usePictureUrl } from "../state/pictureUrls";

/** A picture among a chapter's words, wherever they are only read. `inset` is for one inside a paragraph. */
export function PictureFigure({ picture: { src, alt, place, width, ratio, apart }, inset, className = "", ...rest }: { picture: Picture; inset?: boolean; className?: string; [data: `data-${string}`]: unknown }) {
  const url = usePictureUrl(src);
  const Tag = inset ? "span" : "figure";
  return (
    <Tag className={`${pictureClass({ place, apart })} ${className}`.trim()} style={{ width: `${width}%` }} {...rest}>
      {url ? <img src={url} alt={alt ?? ""} style={{ aspectRatio: ratio }} draggable={false} /> : <span className="picture-gone" style={{ aspectRatio: ratio }}>{alt || t("Picture")}</span>}
    </Tag>
  );
}

/** A paragraph's words with the pictures inside it. Footnotes are left out. */
export const shownHtml = (inlines: Inline[]): string =>
  inlinesToHtml(inlines, false, (note) => {
    const picture = readPicture(note);
    const url = picture && pictureUrl(picture.src);
    return url ? `<span class="${pictureClass(picture)}" style="width: ${picture.width}%"><img src="${escapeHtml(url)}" alt="${escapeHtml(picture.alt ?? "")}" style="aspect-ratio: ${picture.ratio}"/></span>` : "";
  });
