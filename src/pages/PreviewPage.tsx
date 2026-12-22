import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { StoryPreview } from "../components/StoryPreview";
import { getStory } from "../services/firestoreService";
import type { StoryRecord } from "../types";

export function PreviewPage() {
  const { storyId } = useParams<{ storyId: string }>();
  const [story, setStory] = useState<StoryRecord | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!storyId) return;
    getStory(storyId)
      .then((result) => {
        if (!result) setError("找不到這個故事");
        else setStory(result);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "讀取失敗"));
  }, [storyId]);

  if (error) {
    return (
      <main className="story-preview-page">
        <p className="error-text">{error}</p>
        <Link to="/">返回首頁</Link>
      </main>
    );
  }

  if (!story) {
    return <div className="page-loading">載入中…</div>;
  }

  return (
    <main className="story-preview-page">
      <StoryPreview
        personName={story.personName}
        storyTitle={story.storyTitle}
        tags={story.tags}
        content={story.content}
        images={story.images}
        storyId={story.id}
      />
      <div style={{ marginTop: 24 }}>
        <Link to="/">← 返回首頁</Link>
      </div>
    </main>
  );
}
