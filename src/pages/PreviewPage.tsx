import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { HistoryModal } from "../components/HistoryModal";
import { StoryPreview } from "../components/StoryPreview";
import { deleteStoryFully, getStory } from "../services/firestoreService";
import { deleteStoryImages } from "../services/storageService";
import type { StoryRecord } from "../types";

export function PreviewPage() {
  const { storyId } = useParams<{ storyId: string }>();
  const navigate = useNavigate();
  const [story, setStory] = useState<StoryRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!storyId) return;
    getStory(storyId)
      .then((result) => {
        if (!result) setError("找不到這個故事");
        else setStory(result);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "讀取失敗"));
  }, [storyId]);

  async function confirmDelete() {
    if (!story?.id) return;
    const ok = window.confirm("確定要永久刪除這個故事及其圖片、歷史紀錄嗎？");
    if (!ok) return;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteStoryImages(story.id);
      await deleteStoryFully(story.id);
      navigate("/");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "刪除失敗");
    } finally {
      setDeleting(false);
    }
  }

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
      {actionError && <p className="error-text">{actionError}</p>}
      <StoryPreview
        personName={story.personName}
        storyTitle={story.storyTitle}
        tags={story.tags}
        content={story.content}
        images={story.images}
        storyId={story.id}
        actions={
          <>
            <button className="btn btn-ghost" onClick={() => navigate(`/upload/${story.id}`)}>
              編輯
            </button>
            <button className="btn btn-ghost" onClick={() => setHistoryOpen(true)}>
              歷史
            </button>
            <button className="btn btn-danger" disabled={deleting} onClick={confirmDelete}>
              {deleting ? "刪除中…" : "刪除"}
            </button>
          </>
        }
      />
      <div style={{ marginTop: 24 }}>
        <Link to="/">← 返回首頁</Link>
      </div>
      {historyOpen && story && (
        <HistoryModal story={story} onClose={() => setHistoryOpen(false)} />
      )}
    </main>
  );
}
