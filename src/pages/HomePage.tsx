import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ADMIN_EMAIL } from "../firebase";
import {
  fetchStoriesByTags,
  fetchStoriesPage,
  getTags,
  type StoryPage,
} from "../services/firestoreService";
import { deleteStoryFully } from "../services/firestoreService";
import { deleteStoryImages } from "../services/storageService";
import type { StoryRecord } from "../types";
import { CommentModal } from "../components/CommentModal";
import { HistoryModal } from "../components/HistoryModal";

export function HomePage() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [stories, setStories] = useState<StoryRecord[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [lastDocId, setLastDocId] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [commentStory, setCommentStory] = useState<StoryRecord | null>(null);
  const [historyStory, setHistoryStory] = useState<StoryRecord | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((kind: "success" | "error", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    getTags().then(setAllTags).catch(() => setAllTags([]));
  }, []);

  const loadPage = useCallback(
    async (tags: string[], startAfterId: string | null, replace: boolean) => {
      setLoading(true);
      try {
        if (tags.length === 0) {
          const page: StoryPage = await fetchStoriesPage(20, startAfterId);
          setStories((prev) => (replace ? page.stories : [...prev, ...page.stories]));
          setLastDocId(page.lastDocId);
          setHasMore(page.hasMore);
        } else {
          const all = await fetchStoriesByTags(tags);
          setStories(all);
          setLastDocId(null);
          setHasMore(false);
        }
        setLoadError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : "讀取故事失敗";
        setLoadError(message);
        showToast("error", message);
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    loadPage(activeTags, null, true);
  }, [activeTags, loadPage]);

  useEffect(() => {
    function closeMenu(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuFor(null);
      }
    }
    document.addEventListener("mousedown", closeMenu);
    return () => document.removeEventListener("mousedown", closeMenu);
  }, []);

  function toggleTag(tag: string) {
    setActiveTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  async function confirmDelete(story: StoryRecord) {
    if (!story.id) return;
    const ok = window.confirm("確定要永久刪除這個故事及其圖片、歷史紀錄嗎？");
    if (!ok) return;
    setDeletingId(story.id);
    try {
      await deleteStoryImages(story.id);
      await deleteStoryFully(story.id);
      setStories((prev) => prev.filter((item) => item.id !== story.id));
      showToast("success", "已刪除故事");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "刪除失敗");
    } finally {
      setDeletingId(null);
      setMenuFor(null);
    }
  }

  return (
    <>
      <header className="app-header">
        <h1>故事鑑賞平台</h1>
        <div className="header-actions">
          <button className="btn" onClick={() => navigate("/upload")}>＋ 新增故事</button>
          <button className="btn btn-ghost" onClick={() => signOut()}>登出</button>
        </div>
      </header>

      <main className="page">
        {allTags.length > 0 && (
          <div className="tag-filter-row">
            {allTags.map((tag) => (
              <button
                key={tag}
                className={`pill${activeTags.includes(tag) ? " active" : ""}`}
                onClick={() => toggleTag(tag)}
              >
                {tag}
              </button>
            ))}
            {activeTags.length > 0 && (
              <button className="pill" onClick={() => setActiveTags([])}>
                清除篩選
              </button>
            )}
          </div>
        )}

        <table className="story-table">
          <thead>
            <tr>
              <th>人物名稱</th>
              <th>故事標題</th>
              <th>Tag</th>
              <th style={{ textAlign: "right" }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {loadError ? (
              <tr>
                <td colSpan={4} className="empty-state">
                  讀取故事失敗：{loadError}。請確認已登入、email 已驗證，且 Firestore 規則已放行
                  story_gallery_stories。
                </td>
              </tr>
            ) : loading && stories.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty-state">載入中…</td>
              </tr>
            ) : stories.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty-state">
                  還沒有故事，點右上角的「＋」開始新增。
                </td>
              </tr>
            ) : (
              stories.map((story) => (
                <tr key={story.id}>
                  <td>{story.personName}</td>
                  <td>
                    <Link className="story-link" to={`/story/${story.id}`}>
                      {story.storyTitle}
                    </Link>
                    {story.status === "draft" && (
                      <span
                        style={{
                          marginLeft: 8,
                          padding: "2px 8px",
                          borderRadius: 999,
                          background: "var(--accent-soft)",
                          color: "var(--accent-deep)",
                          fontSize: 12,
                        }}
                      >
                        草稿
                      </span>
                    )}
                  </td>
                  <td>{story.tags.join("、")}</td>
                  <td>
                    <div className="row-actions" ref={menuFor === story.id ? menuRef : undefined}>
                      <button
                        className="icon-btn"
                        title="更多操作"
                        onClick={() => setMenuFor(menuFor === story.id ? null : story.id ?? null)}
                      >
                        …
                      </button>
                      <button
                        className="icon-btn danger"
                        title="刪除"
                        disabled={deletingId === story.id}
                        onClick={() => confirmDelete(story)}
                      >
                        ✕
                      </button>
                      {menuFor === story.id && (
                        <div className="menu-pop">
                          <button onClick={() => { setMenuFor(null); navigate(`/upload/${story.id}`); }}>
                            編輯 Edit
                          </button>
                          <button onClick={() => { setMenuFor(null); setCommentStory(story); }}>
                            評論 Comment
                          </button>
                          <button onClick={() => { setMenuFor(null); setHistoryStory(story); }}>
                            歷史 History
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {hasMore && (
          <div style={{ textAlign: "center", marginTop: 20 }}>
            <button
              className="btn btn-secondary"
              disabled={loading}
              onClick={() => loadPage(activeTags, lastDocId, false)}
            >
              {loading ? "載入中…" : "載入更多"}
            </button>
          </div>
        )}
      </main>

      {commentStory && (
        <CommentModal
          story={commentStory}
          adminEmail={ADMIN_EMAIL}
          onClose={() => setCommentStory(null)}
          onSaved={() => {
            showToast("success", "已送出評論");
            setCommentStory(null);
          }}
        />
      )}
      {historyStory && (
        <HistoryModal story={historyStory} onClose={() => setHistoryStory(null)} />
      )}
      {toast && (
        <div className={`toast ${toast.kind}`}>{toast.text}</div>
      )}
    </>
  );
}
