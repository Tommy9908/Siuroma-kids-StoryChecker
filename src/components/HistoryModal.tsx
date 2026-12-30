import { useEffect, useState } from "react";
import { listHistory } from "../services/firestoreService";
import type { HistoryRecord, StoryRecord } from "../types";
import { StoryPreview } from "./StoryPreview";
import { formatTime } from "./CommentModal";

export function HistoryModal({
  story,
  onClose,
}: {
  story: StoryRecord;
  onClose: () => void;
}) {
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [viewing, setViewing] = useState<HistoryRecord | null>(null);

  useEffect(() => {
    if (!story.id) return;
    listHistory(story.id).then(setHistory).catch(() => setHistory([]));
  }, [story.id]);

  return (
    <div className="modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="modal wide">
        <div className="modal-head">
          <h3>Story History</h3>
          <button className="icon-btn" onClick={onClose}>✕</button>
        </div>
        {history.length === 0 ? (
          <div className="empty-state">還沒有歷史紀錄</div>
        ) : (
          <div className="timeline">
            {history.map((item) => (
              <div className="timeline-item" key={item.id}>
                <div>{item.summary}</div>
                <div className="time">{formatTime(item.createdAt)}</div>
                {item.type !== "COMMENT" && item.snapshot && (
                  <button className="btn btn-secondary" onClick={() => setViewing(item)}>
                    查看這個版本
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {viewing?.snapshot && (
        <div className="modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setViewing(null);
        }}>
          <div className="modal wide">
            <div className="modal-head">
              <h3>歷史版本（唯讀）</h3>
              <button className="icon-btn" onClick={() => setViewing(null)}>✕</button>
            </div>
            <StoryPreview
              personName={viewing.snapshot.personName}
              storyTitle={viewing.snapshot.storyTitle}
              tags={viewing.snapshot.tags}
              content={viewing.snapshot.content}
              images={viewing.snapshot.images}
              frameCount={viewing.snapshot.frameCount ?? 4}
            />
          </div>
        </div>
      )}
    </div>
  );
}
