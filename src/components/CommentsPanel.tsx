import { useEffect, useState, type FormEvent } from "react";
import { serverTimestamp } from "firebase/firestore";
import {
  addHistory,
  listHistory,
  touchStoryUpdatedAt,
} from "../services/firestoreService";
import { ADMIN_EMAIL } from "../firebase";
import { formatTime } from "./CommentModal";
import type { HistoryRecord } from "../types";

export function CommentsPanel({ storyId }: { storyId: string }) {
  const [comments, setComments] = useState<HistoryRecord[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadComments();
  }, [storyId]);

  async function loadComments() {
    try {
      const records = await listHistory(storyId);
      setComments(records.filter((item) => item.type === "COMMENT"));
    } catch {
      setComments([]);
    }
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
        createdAt: serverTimestamp(),
        createdBy: ADMIN_EMAIL,
      });
      await touchStoryUpdatedAt(storyId);
      setText("");
      await loadComments();
    } catch (err) {
      setError(err instanceof Error ? err.message : "送出評論失敗");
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
            <div className="comment-item" key={comment.id}>
              <div>{comment.comment}</div>
              <div className="time">{formatTime(comment.createdAt)}</div>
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
    </div>
  );
}
