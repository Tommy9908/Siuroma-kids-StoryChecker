import { useEffect, useState } from "react";
import { getDownloadURL, ref } from "firebase/storage";
import { storage } from "../firebase";

export function StorageImage({
  path,
  alt,
}: {
  path: string;
  alt: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setUrl(null);
    setFailed(false);
    getDownloadURL(ref(storage, path))
      .then((downloadUrl) => {
        if (active) setUrl(downloadUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [path]);

  if (failed) {
    return <div className="slot-empty">圖片載入失敗</div>;
  }
  if (!url) {
    return <div className="slot-empty">載入中…</div>;
  }
  return <img src={url} alt={alt} />;
}
