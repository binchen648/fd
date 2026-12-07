/// <reference types="vite/client" />
import { useState, type ComponentPropsWithoutRef } from 'react';

export function resolveFdAssetUrl(url: string | undefined, base = import.meta.env.BASE_URL): string | undefined {
  return url?.startsWith('/assets/fd/') ? `${base.endsWith('/') ? base : base + '/'}${url.slice(1)}` : url;
}

const silhouette = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#191821"/><circle cx="32" cy="24" r="10" fill="#9a896b"/><path d="M13 54a19 19 0 0 1 38 0" fill="#9a896b"/></svg>',
);

type FdImageProps = ComponentPropsWithoutRef<'img'> & { portraitFallback?: boolean };

export function FdImage({ src, onError, portraitFallback, ...props }: FdImageProps) {
  const [failed, setFailed] = useState<string | undefined>();
  const url = resolveFdAssetUrl(src);
  const fallback = portraitFallback && (!url || failed === url);
  return <img
    {...props}
    src={fallback ? silhouette : url}
    onError={event => {
      if (portraitFallback && url && !fallback) setFailed(url);
      onError?.(event);
    }}
  />;
}
