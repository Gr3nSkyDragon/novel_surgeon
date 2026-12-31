import type { Picture } from "../model/pictures";
import { usePictureUrl } from "../state/pictureUrls";

/** A picture among a chapter's words, wherever they are only read. */
export function PictureFigure({ picture: { src, alt, place, width, ratio }, className = "", ...rest }: { picture: Picture; className?: string; [data: `data-${string}`]: unknown }) {
  const url = usePictureUrl(src);
  return (
    <figure className={`picture ${place} ${className}`.trim()} style={{ width: `${width}%` }} {...rest}>
      {url ? <img src={url} alt={alt ?? ""} style={{ aspectRatio: ratio }} draggable={false} /> : <span className="picture-gone" style={{ aspectRatio: ratio }}>{alt || "Picture"}</span>}
    </figure>
  );
}
