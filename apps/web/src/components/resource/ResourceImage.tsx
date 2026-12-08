'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { getResourceFallbackImage } from '@/lib/resource-images';

interface ResourceImageProps {
  src?: string | null;
  alt: string;
  category?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}

export function ResourceImage({
  src,
  alt,
  category,
  sizes,
  priority = false,
  className = 'object-cover',
}: ResourceImageProps) {
  const fallbackSrc = getResourceFallbackImage(category);
  const initialSrc = src && src.trim().length > 0 ? src : fallbackSrc;

  const [imgSrc, setImgSrc] = useState<string>(initialSrc);
  const [failed, setFailed] = useState<boolean>(!src || src.trim().length === 0);

  useEffect(() => {
    const next = src && src.trim().length > 0 ? src : fallbackSrc;
    setImgSrc(next);
    setFailed(!src || src.trim().length === 0);
  }, [src, fallbackSrc]);

  const isSvg = imgSrc.endsWith('.svg');
  const isRemote = imgSrc.startsWith('http://') || imgSrc.startsWith('https://');

  return (
    <Image
      src={imgSrc}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      unoptimized={failed || isSvg || isRemote}
      onError={() => {
        if (!failed) {
          setFailed(true);
          setImgSrc(fallbackSrc);
        }
      }}
      className={className}
    />
  );
}
