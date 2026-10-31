import React from 'react';
import profileImg from '../profile.jpg';
import type { Branding, BrandShape, Crop } from '../data/content';
import { tl } from '../i18n';

/** The profile photo: the uploaded one, or the built-in photo. */
export const brandPhoto = (b: Branding) => b.photo || profileImg;

export const shapeRadius: Record<BrandShape, string> = { circle: '9999px', rounded: '28%', square: '12%' };

/** An image framed inside its box: zoomed around a focus point, never leaving gaps. */
export const CropImg = ({ src, crop, alt, className = '' }: { src: string; crop: Crop; alt: string; className?: string }) => (
  <img
    src={src}
    alt={alt}
    draggable={false}
    className={`absolute inset-0 h-full w-full object-cover ${className}`}
    style={{ objectPosition: `${crop.x}% ${crop.y}%`, transform: `scale(${crop.zoom / 100})`, transformOrigin: `${crop.x}% ${crop.y}%` }}
  />
);

/**
 * Header / footer mark: photo, uploaded brand logo or initials, in the chosen shape and size.
 * `size` is in px; on phones the header caps it at 44px so the bar stays compact.
 */
export const BrandMark = ({ b, size, status = b.status, capOnPhone = false, alt = 'Al Amin' }: { b: Branding; size?: number; status?: boolean; capOnPhone?: boolean; alt?: string }) => {
  const px = size ?? b.size;
  const radius = shapeRadius[b.shape];
  const box = capOnPhone ? 'h-[min(var(--bm),2.75rem)] w-[min(var(--bm),2.75rem)] sm:h-[var(--bm)] sm:w-[var(--bm)]' : 'h-[var(--bm)] w-[var(--bm)]';
  return (
    <span className={`relative inline-block shrink-0 ${box}`} style={{ ['--bm' as string]: `${px}px` } as React.CSSProperties}>
      <span
        className={`absolute inset-0 overflow-hidden ${b.ring ? 'ring-2 ring-fuchsia-500 shadow-lg shadow-fuchsia-500/40' : 'shadow-md'} ${b.mark === 'initials' ? 'bg-gradient-to-br from-purple-600 via-fuchsia-600 to-pink-500' : b.mark === 'logo' ? 'bg-white' : 'bg-white'}`}
        style={{ borderRadius: radius }}
      >
        {b.mark === 'photo' && <CropImg src={brandPhoto(b)} crop={b.headerCrop} alt={alt} />}
        {b.mark === 'logo' && (b.logo
          ? <img src={b.logo} alt={alt} draggable={false} className="absolute inset-0 h-full w-full object-contain p-[8%]" />
          : <CropImg src={brandPhoto(b)} crop={b.headerCrop} alt={alt} />)}
        {b.mark === 'initials' && (
          <span className="absolute inset-0 flex items-center justify-center font-display font-bold tracking-tight text-white" style={{ fontSize: `calc(var(--bm) * ${b.initials.length > 2 ? 0.32 : 0.4})` }}>
            {b.initials || 'AA'}
          </span>
        )}
      </span>
      {status && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3" title={tl('Available now', 'এখন সক্রিয়')}>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-green-400 opacity-75" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-green-500 ring-2 ring-white dark:ring-[#05011a]" />
        </span>
      )}
    </span>
  );
};
