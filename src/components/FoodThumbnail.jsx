import { useState } from 'react';
import { resolveFoodCategoryKind } from '../data/foodThumbCategory';

function CategoryIllustration({ kind }) {
  switch (kind) {
    case 'rice':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <path d="M8 18C8 13.8 12.2 11 18 11C23.8 11 28 13.8 28 18" fill="var(--thumb-soft, #D8EBD9)" stroke="var(--accent-green)" strokeWidth="1.7" />
          <path d="M6.5 18.5H29.5C29 24.5 24.3 28 18 28C11.7 28 7 24.5 6.5 18.5Z" fill="var(--surface-card)" stroke="var(--accent-green)" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M13 8.5C13 7 14 6.5 14 5M18 8C18 6.5 19 6 19 4.5M23 8.5C23 7 24 6.5 24 5" stroke="var(--accent-progress, #43A76A)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'bread':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <ellipse cx="18" cy="21" rx="11.5" ry="6.5" fill="var(--thumb-soft, #D8EBD9)" stroke="var(--accent-green)" strokeWidth="1.7" />
          <ellipse cx="18" cy="17.5" rx="9" ry="4.5" fill="var(--surface-card)" stroke="var(--accent-green)" strokeWidth="1.7" />
          <circle cx="15" cy="17.5" r="1" fill="var(--accent-progress, #43A76A)" />
          <circle cx="19.5" cy="16.8" r="1" fill="var(--accent-progress, #43A76A)" />
          <circle cx="21" cy="18.8" r="0.9" fill="var(--accent-progress, #43A76A)" />
        </svg>
      );
    case 'curry':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <path d="M7 17.5H29C28.4 23.8 23.8 27.5 18 27.5C12.2 27.5 7.6 23.8 7 17.5Z" fill="var(--surface-card)" stroke="var(--accent-green)" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M9.5 17.5C10.8 14.5 14 13.5 18 13.5C22 13.5 25.2 14.5 26.5 17.5" fill="var(--thumb-soft, #D8EBD9)" stroke="var(--accent-progress, #43A76A)" strokeWidth="1.7" />
          <path d="M15.5 12C16.5 10.6 19.5 10.6 20.5 12" stroke="var(--accent-green)" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'fruit':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <path d="M18 11.5C13 11.5 9.5 15 9.5 20C9.5 24.8 13 28 18 28C23 28 26.5 24.8 26.5 20C26.5 15 23 11.5 18 11.5Z" fill="var(--thumb-soft, #D8EBD9)" stroke="var(--accent-green)" strokeWidth="1.7" />
          <path d="M18 11.5C18 9 19.5 7 22 6.5C21.5 9 20 10.8 18 11.5Z" fill="var(--accent-progress, #43A76A)" stroke="var(--accent-green)" strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );
    case 'drink':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <path d="M11 12H25L23.2 27.5H12.8L11 12Z" fill="var(--surface-card)" stroke="var(--accent-green)" strokeWidth="1.7" strokeLinejoin="round" />
          <path d="M12.2 18.5H23.8L23 26.2H13L12.2 18.5Z" fill="var(--thumb-soft, #D8EBD9)" />
          <path d="M20 12L22.8 6.5H25.5" stroke="var(--accent-progress, #43A76A)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'packaged':
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <rect x="9" y="9" width="18" height="19" rx="3" fill="var(--surface-card)" stroke="var(--accent-green)" strokeWidth="1.7" />
          <path d="M9 14.5H27" stroke="var(--accent-progress, #43A76A)" strokeWidth="1.6" />
          <path d="M14 19V23.5M17.5 19V23.5M21 19V23.5" stroke="var(--accent-green)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'neutral':
    default:
      return (
        <svg viewBox="0 0 36 36" width="26" height="26" fill="none" aria-hidden="true">
          <circle cx="18" cy="18" r="9.5" fill="var(--surface-card)" stroke="var(--accent-green)" strokeWidth="1.7" />
          <circle cx="18" cy="18" r="5.5" fill="var(--thumb-soft, #D8EBD9)" />
          <path d="M18 14.5V21.5M14.5 18H21.5" stroke="var(--accent-green)" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
  }
}

export default function FoodThumbnail({ food, imageSrc = null, size = 44 }) {
  const resolvedSrc = imageSrc || food?.imageUrl || food?.image_url || food?.image || '';
  const [failedSrc, setFailedSrc] = useState(null);

  const dim = Math.max(40, Math.min(48, Number(size) || 44));
  const kind = resolveFoodCategoryKind(food);
  const imgFailed = Boolean(resolvedSrc) && failedSrc === resolvedSrc;
  const showImage = Boolean(resolvedSrc) && !imgFailed;

  return (
    <div
      className="food-thumb-box"
      style={{
        width: dim,
        height: dim,
        minWidth: dim,
        minHeight: dim,
      }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={resolvedSrc}
          alt=""
          width={dim}
          height={dim}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(resolvedSrc)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : (
        <CategoryIllustration kind={kind} />
      )}
    </div>
  );
}
