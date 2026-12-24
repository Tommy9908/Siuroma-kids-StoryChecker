import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ADMIN_EMAIL } from "../firebase";
import {
  fetchStoriesByTags,
  fetchStoriesPage,
  getTags,
  hasUncheckedComment,
  publishStory,
  setStoryUncheckedFlagOnly,
  type StoryPage,
} from "../services/firestoreService";
import { deleteStoryFully } from "../services/firestoreService";
import { deleteStoryImages } from "../services/storageService";
import type { StoryRecord } from "../types";
import { isStoryPublishable } from "../lib/validation";
import { CommentModal } from "../components/CommentModal";
import { HistoryModal } from "../components/HistoryModal";

async function resolveUncheckedFlags(
  stories: StoryRecord[],
): Promise<StoryRecord[]> {
  return Promise.all(
    stories.map(async (story) => {
      if (story.hasUncheckedComments !== undefined || !story.id) return story;
      try {
        const has = await hasUncheckedComment(story.id);
        await setStoryUncheckedFlagOnly(story.id, has);
        return { ...story, hasUncheckedComments: has };
      } catch {
        return story;
      }
    }),
  );
}

export function HomePage() {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const [stories, setStories] = useState<StoryRecord[]>([]);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [activeTags, setActiveTags] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [onlyUnresolved, setOnlyUnresolved] = useState(false);
  const [checkFilter, setCheckFilter] = useState<"all" | "checked" | "unchecked">("all");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [commentStory, setCommentStory] = useState<StoryRecord | null>(null);
  const [historyStory, setHistoryStory] = useState<StoryRecord | null>(null);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const pageStartsRef = useRef<Array<string | null>>([null]);

  const showToast = useCallback((kind: "success" | "error", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    getTags().then(setAllTags).catch(() => setAllTags([]));
  }, []);

  const loadPage = useCallback(
    async (
      tags: string[],
      search: string,
      onlyUnresolved: boolean,
      checkFilter: "all" | "checked" | "unchecked",
      pageNumber: number,
    ) => {
      setLoading(true);
      try {
        const query = search.trim().toLowerCase();
        if (tags.length === 0 && !query && !onlyUnresolved && checkFilter === "all") {
          const startAfterId = pageStartsRef.current[pageNumber - 1] ?? null;
          const page: StoryPage = await fetchStoriesPage(20, startAfterId);
          const resolved = await resolveUncheckedFlags(page.stories);
          setStories(resolved);
          setHasMore(page.hasMore);
          if (pageStartsRef.current.length === pageNumber) {
            pageStartsRef.current.push(page.lastDocId);
          }
        } else {
          let all = await fetchStoriesByTags(tags);
          if (query) {
            all = all.filter(
              (story) =>
                story.personName.toLowerCase().includes(query) ||
                story.storyTitle.toLowerCase().includes(query),
            );
          }
          if (onlyUnresolved) {
            all = all.filter((story) => story.hasUncheckedComments === true);
          }
          if (checkFilter === "checked") {
            all = all.filter((story) => story.checked === true);
          } else if (checkFilter === "unchecked") {
            all = all.filter((story) => story.checked !== true);
          }
          all = await resolveUncheckedFlags(all);
          setStories(all);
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
    pageStartsRef.current = [null];
    setPage(1);
    loadPage(activeTags, searchQuery, onlyUnresolved, checkFilter, 1);
  }, [activeTags, searchQuery, onlyUnresolved, checkFilter, loadPage]);

  function goToPage(nextPage: number) {
    setPage(nextPage);
    loadPage(activeTags, searchQuery, onlyUnresolved, checkFilter, nextPage);
  }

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

  function toggleCheckFilter(value: "checked" | "unchecked") {
    setCheckFilter((prev) => (prev === value ? "all" : value));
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

  async function publishDraft(story: StoryRecord) {
    if (!story.id) return;
    if (!isStoryPublishable(story)) {
      showToast("error", "這個故事內容不完整（需要四張圖片和起承轉合），無法發佈");
      setMenuFor(null);
      return;
    }
    try {
      await publishStory(story.id);
      setStories((prev) =>
        prev.map((item) =>
          item.id === story.id ? { ...item, status: "published" } : item,
        ),
      );
      showToast("success", "已發佈為正式故事");
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "發佈失敗");
    } finally {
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
        <div className="filter-bar">
          <div className="filter-group">
            <span className="filter-label">搜尋</span>
            <input
              className="search-input"
              type="search"
              placeholder="搜尋人物名稱或故事標題..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            {searchQuery && (
              <button className="btn btn-ghost" onClick={() => setSearchQuery("")}>
                X
              </button>
            )}
          </div>

          <div className="filter-group">
            <span className="filter-label">故事狀態</span>
            <button
              className={`pill${onlyUnresolved ? " active" : ""}`}
              onClick={() => setOnlyUnresolved((value) => !value)}
            >
              有評論未解決
            </button>
            <button
              className={`pill${checkFilter === "checked" ? " active" : ""}`}
              onClick={() => toggleCheckFilter("checked")}
            >
              已檢查的故事
            </button>
            <button
              className={`pill${checkFilter === "unchecked" ? " active" : ""}`}
              onClick={() => toggleCheckFilter("unchecked")}
            >
              未檢查的故事
            </button>
          </div>

          {allTags.length > 0 && (
            <div className="filter-group filter-group--tags">
              <span className="filter-label">Tag</span>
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
        </div>

        <div className="story-list">
          <div className="story-row story-row--head">
            <div className="story-cell">名稱</div>
            <div className="story-cell">故事標題</div>
            <div className="story-cell">標籤</div>
            <div className="story-cell story-actions">操作</div>
          </div>

          {loadError ? (
            <div className="story-empty">
              讀取故事失敗：{loadError}。請確認已登入、email 已驗證，且 Firestore 規則已放行
              story_gallery_stories。
            </div>
          ) : loading && stories.length === 0 ? (
            <div className="story-empty">載入中…</div>
          ) : stories.length === 0 ? (
            <div className="story-empty">還沒有故事，點右上角的「＋」開始新增。</div>
          ) : (
            stories.map((story) => (
              <div
                className={`story-row${story.checked ? " checked" : " unchecked"}${menuFor === story.id ? " menu-open" : ""}`}
                key={story.id}
                onClick={() => story.id && navigate(`/story/${story.id}`)}
              >
                {story.hasUncheckedComments && (
                  <span className="unchecked-badge" title="該故事有評論未檢查">!</span>
                )}
                <div className="story-cell">{story.personName}</div>
                <div className="story-cell">
                  <span className="story-title">{story.storyTitle}</span>
                  {story.status === "draft" && <span className="draft-badge">草稿</span>}
                </div>
                <div className="story-cell">{story.tags.join("、")}</div>
                <div className="story-cell story-actions">
                  <div className="row-actions" ref={menuFor === story.id ? menuRef : undefined}>
                    <button
                      className="icon-btn"
                      title="更多操作"
                      onClick={(event) => {
                        event.stopPropagation();
                        setMenuFor(menuFor === story.id ? null : story.id ?? null);
                      }}
                    >
                      …
                    </button>
                    <button
                      className="icon-btn danger"
                      title="刪除"
                      disabled={deletingId === story.id}
                      onClick={(event) => {
                        event.stopPropagation();
                        confirmDelete(story);
                      }}
                    >
                      ✕
                    </button>
                    {menuFor === story.id && (
                      <div className="menu-pop">
                        <button onClick={(event) => { event.stopPropagation(); setMenuFor(null); navigate(`/upload/${story.id}`); }}>
                          編輯 Edit
                        </button>
                        {story.status === "draft" && (
                          <button onClick={(event) => { event.stopPropagation(); publishDraft(story); }}>
                            發佈 Publish
                          </button>
                        )}
                        <button onClick={(event) => { event.stopPropagation(); setMenuFor(null); setCommentStory(story); }}>
                          評論 Comment
                        </button>
                        <button onClick={(event) => { event.stopPropagation(); setMenuFor(null); setHistoryStory(story); }}>
                          歷史 History
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {activeTags.length === 0 && !searchQuery.trim() && !onlyUnresolved && checkFilter === "all" && (
          <div className="pagination">
            <button
              className="btn btn-secondary"
              disabled={loading || page <= 1}
              onClick={() => goToPage(page - 1)}
            >
              上一頁
            </button>
            <span className="pagination-current">第 {page} 頁</span>
            <button
              className="btn btn-secondary"
              disabled={loading || !hasMore}
              onClick={() => goToPage(page + 1)}
            >
              下一頁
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
