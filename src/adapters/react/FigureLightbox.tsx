import { Check, Copy, X } from "lucide-react";
import { type JSX, useEffect, useState } from "react";

export interface LightboxPayload {
  readonly kind: "image" | "code" | "table" | "mermaid";
  readonly title: string;
  readonly html?: string;
  readonly src?: string;
  readonly alt?: string;
  readonly copyText?: string;
}

export interface FigureLightboxProps {
  readonly payload: LightboxPayload | null;
  readonly onClose: () => void;
}

/**
 * 縦書き紙面内の横組み図表ボックス（写真・コード・表・Mermaid図）を
 * 拡大閲覧・コピーするためのライトボックス。
 */
export function FigureLightbox({
  payload,
  onClose,
}: FigureLightboxProps): JSX.Element | null {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!payload) return;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [payload, onClose]);

  if (!payload) return null;

  const handleCopy = async () => {
    if (!payload.copyText || !navigator.clipboard) return;
    await navigator.clipboard.writeText(payload.copyText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      aria-label={payload.title}
      aria-modal="true"
      className="baiten-lightbox"
      role="dialog"
    >
      <div
        className="baiten-lightbox__backdrop"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="baiten-lightbox__card">
        <header className="baiten-lightbox__head">
          <h3>{payload.title}</h3>
          <div className="baiten-lightbox__actions">
            {payload.copyText ? (
              <button
                className="baiten-lightbox__btn"
                onClick={() => void handleCopy()}
                type="button"
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? "コピー済み" : "コピー"}</span>
              </button>
            ) : null}
            <button
              aria-label="閉じる"
              className="baiten-lightbox__btn"
              onClick={onClose}
              type="button"
            >
              <X size={16} />
            </button>
          </div>
        </header>
        <div className="baiten-lightbox__body">
          {payload.src ? (
            <figure className="baiten-lightbox__img-wrap">
              <img alt={payload.alt ?? payload.title} src={payload.src} />
              {payload.alt ? <figcaption>{payload.alt}</figcaption> : null}
            </figure>
          ) : payload.html ? (
            <div
              className="baiten-lightbox__html"
              // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown HTMLを表示
              dangerouslySetInnerHTML={{ __html: payload.html }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
