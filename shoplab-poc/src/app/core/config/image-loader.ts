import { IMAGE_LOADER, ImageLoaderConfig } from '@angular/common';
import { Provider, inject } from '@angular/core';
import { API_BASE_URL } from './api-base-url.token';

/**
 * M4: NgOptimizedImage asks a loader "give me a URL for this src at this width" and builds
 * `srcset` from the answers. Real CDNs resize on the fly; shoplab-api only has two files per
 * product (400px and 800px), so the loader snaps to the nearest one.
 *
 * Usage: <img [ngSrc]="product.slug" ngSrcset="400w, 800w" width="400" height="300">
 */
export function provideProductImageLoader(): Provider {
  return {
    provide: IMAGE_LOADER,
    useFactory: () => {
      const origin = new URL(inject(API_BASE_URL)).origin;
      return (config: ImageLoaderConfig) =>
        `${origin}/images/${config.src}-${(config.width ?? 800) <= 400 ? 400 : 800}.svg`;
    },
  };
}
