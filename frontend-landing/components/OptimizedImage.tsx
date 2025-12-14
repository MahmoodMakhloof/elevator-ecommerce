import Image from 'next/image';
import { CSSProperties } from 'react';

interface OptimizedImageProps {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  priority?: boolean;
  className?: string;
  style?: CSSProperties;
  sizes?: string;
  fill?: boolean;
  contain?: boolean;
  quality?: number;
}

/**
 * Optimized image component with SEO-friendly attributes
 * Supports responsive images, lazy loading, and modern formats (WebP, AVIF)
 */\nexport function OptimizedImage({\n  src,\n  alt,\n  width,\n  height,\n  priority = false,\n  className = '',\n  style,\n  sizes,\n  fill = false,\n  contain = false,\n  quality = 75,\n}: OptimizedImageProps) {\n  // Add CDN URL if using relative path\n  const imageSrc = src.startsWith('http') ? src : `https://res.cloudinary.com/demo/image/fetch/${src}`;\n\n  const imageProps = {\n    src: imageSrc,\n    alt: alt || 'MontraLifts Image',\n    priority,\n    quality,\n    className,\n    style,\n    sizes: sizes || '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',\n  };\n\n  if (fill) {\n    return (\n      <Image\n        {...imageProps}\n        fill\n        style={{\n          ...style,\n          objectFit: contain ? 'contain' : 'cover',\n          objectPosition: 'center',\n        }}\n      />\n    );\n  }\n\n  if (!width || !height) {\n    return (\n      <img\n        src={imageSrc}\n        alt={alt || 'MontraLifts Image'}\n        loading=\"lazy\"\n        className={className}\n        style={style}\n      />\n    );\n  }\n\n  return (\n    <Image\n      {...imageProps}\n      width={width}\n      height={height}\n    />\n  );\n}\n\ninterface ResponsiveImageProps {\n  src: string;\n  alt: string;\n  className?: string;\n  sizes?: string;\n  priority?: boolean;\n}\n\n/**\n * Responsive image component that adapts to different screen sizes\n * Uses picture element for art direction\n */\nexport function ResponsiveImage({\n  src,\n  alt,\n  className = '',\n  sizes = '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw',\n  priority = false,\n}: ResponsiveImageProps) {\n  return (\n    <picture>\n      <source media=\"(min-width: 1024px)\" srcSet={`${src}?w=1024&q=80&auto=format`} />\n      <source media=\"(min-width: 640px)\" srcSet={`${src}?w=640&q=80&auto=format`} />\n      <img\n        src={`${src}?w=480&q=80&auto=format`}\n        alt={alt}\n        className={className}\n        loading={priority ? 'eager' : 'lazy'}\n      />\n    </picture>\n  );\n}\n