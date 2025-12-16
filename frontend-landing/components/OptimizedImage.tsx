import Image from "next/image";
import { CSSProperties } from "react";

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
 */
export function OptimizedImage({
  src,
  alt,
  width,
  height,
  priority = false,
  className = "",
  style,
  sizes,
  fill = false,
  contain = false,
  quality = 75,
}: OptimizedImageProps) {
  // Add CDN URL if using relative path
  const imageSrc = src.startsWith("http")
    ? src
    : `https://res.cloudinary.com/demo/image/fetch/${src}`;

  const imageProps = {
    src: imageSrc,
    alt: alt || "MontraLifts Image",
    priority,
    quality,
    className,
    style,
    sizes: sizes || "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  };

  if (fill) {
    return (
      <Image
        {...imageProps}
        fill
        style={{
          ...style,
          objectFit: contain ? "contain" : "cover",
          objectPosition: "center",
        }}
      />
    );
  }

  if (!width || !height) {
    return (
      <img
        src={imageSrc}
        alt={alt || "MontraLifts Image"}
        loading="lazy"
        className={className}
        style={style}
      />
    );
  }

  return <Image {...imageProps} width={width} height={height} />;
}

interface ResponsiveImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}

/**
 * Responsive image component that adapts to different screen sizes
 * Uses picture element for art direction
 */
export function ResponsiveImage({
  src,
  alt,
  className = "",
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  priority = false,
}: ResponsiveImageProps) {
  return (
    <picture>
      <source
        media="(min-width: 1024px)"
        srcSet={`${src}?w=1024&q=80&auto=format`}
      />
      <source
        media="(min-width: 640px)"
        srcSet={`${src}?w=640&q=80&auto=format`}
      />
      <img
        src={`${src}?w=480&q=80&auto=format`}
        alt={alt}
        className={className}
        loading={priority ? "eager" : "lazy"}
      />
    </picture>
  );
}
