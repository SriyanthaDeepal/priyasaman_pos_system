import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

export default function ProductThumbnail({ id, token, fallback, style }: {
  id?: string;
  token?: string;
  fallback: ReactNode;
  style?: CSSProperties;
}) {
  const [image, setImage] = useState<{ id: string; url: string }>();

  useEffect(() => {
    if (!id || !token) return;
    const request = new AbortController();
    let url: string | undefined;
    void fetch(`/api/v1/products/thumbnails/${id}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: request.signal,
    }).then(async response => {
      if (!response.ok) return;
      const blob = await response.blob();
      if (request.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setImage({ id, url });
    }).catch(() => undefined);
    return () => {
      request.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [id, token]);

  return image && image.id === id ? <img src={image.url} alt="" style={style}
    onError={() => setImage(undefined)} /> : <span>{fallback}</span>;
}
