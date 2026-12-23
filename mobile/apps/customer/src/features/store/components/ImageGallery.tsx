/**
 * OWNER: agent "customer-store".
 * A product's photos: the whole part on white, edge to edge, swiped (core PhotoPager).
 */

import { PhotoPager, useI18n } from '@montra/core';
import { ProductImage } from './ProductImage';

/** Low enough that the name and the price share the first screen; capped for tablets. */
const height = (width: number) => Math.min(Math.round(width * 0.8), 420);

export function ImageGallery({ images, name }: { images: string[]; name: string }) {
  const { t } = useI18n();
  return (
    <PhotoPager
      images={images}
      heightFor={height}
      fit="contain"
      padding={24}
      labelFor={(i, total) => t('store.item.photoOf', { index: i + 1, total, name })}
      placeholder={<ProductImage uri={null} accessibilityLabel={name} iconSize={80} />}
    />
  );
}
