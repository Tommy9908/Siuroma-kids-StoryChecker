import { useEffect, useRef, useState, type FormEvent } from "react";
import { serverTimestamp } from "firebase/firestore";
import {
  addHistory,
  deleteHistoryEvent,
  listHistory,
  setStoryHasUncheckedComments,
  setStoryUncheckedFlagOnly,
  updateHistoryChecked,
} from "../services/firestoreService";
import { ADMIN_EMAIL } from "../firebase";
import { formatTime } from "./CommentModal";
import type { HistoryRecord } from "../types";

export function CommentsPanel({ storyId }: { storyId: string }) {
  const [comments, setComments] = useState<HistoryRecord[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [checkedFlash, setCheckedFlash] = useState(false);
  const flashTimer = useRef<number | null>(null);

  useEffect(() => {
    loadComments();
    return () => {
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
    };
  }, [storyId]);

  async function loadComments() {
    try {
      const records = await listHistory(storyId);
      const list = records.filter((item) => item.type === "COMMENT");
      setComments(list);
      setStoryUncheckedFlagOnly(storyId, list.some((item) => !item.checked)).catch(
        () => undefined,
      );
    } catch {
      setComments([]);
    }
  }

  function showCheckedFlash() {
    setCheckedFlash(true);
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setCheckedFlash(false), 1000);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const value = text.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await addHistory(storyId, {
        type: "COMMENT",
        summary: `評論了：${value}`,
        comment: value,
        checked: false,
        createdAt: serverTimestamp(),
        createdBy: ADMIN_EMAIL,
      });
      await setStoryHasUncheckedComments(storyId, true);
      setText("");
      await loadComments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "送出評論失敗");
    } finally {
      setBusy(false);
    }
  }

  async function toggleCheck(comment: HistoryRecord) {
    if (!comment.id) return;
    setBusy(true);
    setError(null);
    try {
      const next = !comment.checked;
      await updateHistoryChecked(storyId, comment.id, next);
      const records = await listHistory(storyId);
      const list = records.filter((item) => item.type === "COMMENT");
      setComments(list);
      await setStoryHasUncheckedComments(storyId, list.some((item) => !item.checked));
      if (next) showCheckedFlash();
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新 Checked 狀態失敗");
    } finally {
      setBusy(false);
    }
  }

  async function deleteComment(comment: HistoryRecord) {
    if (!comment.id) return;
    const ok = window.confirm("確定要刪除這條評論嗎？");
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await deleteHistoryEvent(storyId, comment.id);
      const records = await listHistory(storyId);
      const list = records.filter((item) => item.type === "COMMENT");
      setComments(list);
      await setStoryHasUncheckedComments(storyId, list.some((item) => !item.checked));
    } catch (err) {
      setError(err instanceof Error ? err.message : "刪除評論失敗");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="comments-panel">
      <h3 className="panel-title">評論</h3>
      <div className="comment-list">
        {comments.length === 0 ? (
          <div className="empty-state">還沒有評論</div>
        ) : (
          comments.map((comment) => (
            <div
              className={`comment-item${comment.checked ? " checked" : ""}`}
              key={comment.id}
            >
              <div className="comment-actions">
                <button
                  className="comment-delete"
                  title="刪除評論"
                  disabled={busy}
                  onClick={() => deleteComment(comment)}
                >
                  ✕
                </button>
                <button
                  className="comment-check"
                  title={comment.checked ? "已 Checked" : "標記為 Checked"}
                  disabled={busy}
                  onClick={() => toggleCheck(comment)}
                >
                  {comment.checked ? "✓" : ""}
                </button>
              </div>
              <div className="comment-text">{comment.comment}</div>
              <div className="comment-meta">
                <span className="time">{formatTime(comment.createdAt)}</span>
                <span className={`comment-state ${comment.checked ? "checked" : "unchecked"}`}>
                  {comment.checked ? "Checked" : "UnChecked"}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
      <form onSubmit={submit}>
        <div className="field">
          <textarea
            rows={3}
            value={text}
            placeholder="輸入評論內容..."
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        {error && <p className="error-text">{error}</p>}
        <button className="btn" type="submit" disabled={busy || !text.trim()}>
          {busy ? "送出中…" : "Submit"}
        </button>
      </form>

      {checkedFlash && (
        <div className="center-flash">
          <span>✅️ Checked</span>
        </div>
      )}
    </div>
  );
}
