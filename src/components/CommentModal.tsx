import { useEffect, useState, type FormEvent } from "react";
import { serverTimestamp } from "firebase/firestore";
import {
  addHistory,
  listHistory,
  setStoryHasUncheckedComments,
} from "../services/firestoreService";
import type { HistoryRecord, StoryRecord } from "../types";

export function CommentModal({
  story,
  adminEmail,
  onClose,
  onSaved,
}: {
  story: StoryRecord;
  adminEmail: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [comments, setComments] = useState<HistoryRecord[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!story.id) return;
    listHistory(story.id)
      .then((records) => setComments(records.filter((item) => item.type === "COMMENT")))
      .catch(() => setComments([]));
  }, [story.id]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!story.id || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await addHistory(story.id, {
        type: "COMMENT",
        summary: `評論了：${text.trim()}`,
        comment: text.trim(),
        checked: false,
        createdAt: serverTimestamp(),
        createdBy: adminEmail,
      });
      await setStoryHasUncheckedComments(story.id, true);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "送出評論失敗");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal">
        <div className="modal-head">
          <h3>Story Comments</h3>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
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
              required
            />
          </div>
          {error && <p className="error-text">{error}</p>}
          <button className="btn" type="submit" disabled={busy || !text.trim()}>
            {busy ? "送出中…" : "Submit"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function formatTime(value: unknown): string {
  if (!value) return "";
  const date = valueToDate(value);
  if (!date) return "";
  return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(
    date.getDate(),
  ).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(
    date.getMinutes(),
  ).padStart(2, "0")}`;
}

function valueToDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === "object" && value !== null) {
    const candidate = value as { toDate?: () => Date; seconds?: number };
    if (typeof candidate.toDate === "function") return candidate.toDate();
    if (typeof candidate.seconds === "number") {
      return new Date(candidate.seconds * 1000);
    }
  }
  return null;
}
