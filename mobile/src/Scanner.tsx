import { t } from "../../src/i18n";
import { useEffect, useRef, useState } from "react";
import { pairWith } from "./desk";

/** Looks for the desktop's code through the camera. The picture is only ever looked at here. */
export function Scanner({ onPaired }: { onPaired: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState("");
  const [other, setOther] = useState(false);
  const paired = useRef(onPaired);
  paired.current = onPaired;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    let timer = 0;
    void (async () => {
      try {
        const [{ default: read }, found] = await Promise.all([import("jsqr"), navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } } })]);
        stream = found;
        if (gone) return found.getTracks().forEach((track) => track.stop());
        const picture = video.current!;
        picture.srcObject = found;
        await picture.play();
        const canvas = document.createElement("canvas");
        const pen = canvas.getContext("2d", { willReadFrequently: true })!;
        const look = () => {
          if (gone) return;
          const scale = Math.min(1, 800 / Math.max(picture.videoWidth, picture.videoHeight, 1));
          canvas.width = Math.round(picture.videoWidth * scale);
          canvas.height = Math.round(picture.videoHeight * scale);
          if (canvas.width && canvas.height) {
            pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
            const code = read(pen.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" });
            if (code?.data) {
              if (pairWith(code.data)) return paired.current();
              setOther(true);
            }
          }
          timer = window.setTimeout(look, 120);
        };
        look();
      } catch (reason) {
        if (!gone) setProblem((reason as Error).name === "NotAllowedError" ? t("Allow the camera for Apprentice in the phone's settings.") : t("Couldn't open the camera."));
      }
    })();
    return () => {
      gone = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (problem) return <p role="alert">{problem}</p>;
  return (
    <>
      <video ref={video} className="scanner" aria-label={t("Camera")} muted playsInline />
      <p>{other ? t("Wrong code. On the desktop, click the phone button at the top, then Scan a code.") : t("On the desktop, click the phone button at the top, then Scan a code.")}</p>
    </>
  );
}
