import { useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { FrameCount, StoryContent, StoryImage } from "../types";
import { EMPTY_STORY_CONTENT, FRAME_SEGMENTS, SEGMENT_LABELS } from "../types";
import { CommentsPanel } from "./CommentsPanel";
import { StorageImage } from "./StorageImage";

interface StoryPreviewProps {
  personName: string;
  storyTitle: string;
  tags: string[];
  content: StoryContent;
  images: StoryImage[];
  frameCount?: FrameCount;
  storyId?: string;
  actions?: ReactNode;
  onBack?: () => void;
}

export function StoryPreview({
  personName,
  storyTitle,
  tags,
  content,
  images,
  frameCount = 4,
  storyId,
  actions,
  onBack,
}: StoryPreviewProps) {
  const [mode, setMode] = useState<"segmented" | "overview">("overview");
  const [activeIndex, setActiveIndex] = useState(0);
  const [contentMinHeight, setContentMinHeight] = useState(0);
  const overviewRef = useRef<HTMLDivElement | null>(null);

  const segmentOrder = FRAME_SEGMENTS[frameCount] ?? FRAME_SEGMENTS[4];
  const safeContent = { ...EMPTY_STORY_CONTENT, ...content };
  const ordered = [...images].sort((a, b) => a.slot - b.slot);
  const activeImage = ordered[activeIndex];
  const activeSegment =
    activeImage?.segment ?? segmentOrder[activeIndex] ?? segmentOrder[0];

  useLayoutEffect(() => {
    if (mode !== "overview" || !overviewRef.current) return;
    const blocks = Array.from(
      overviewRef.current.querySelectorAll<HTMLElement>(".overview-card-content"),
    );
    if (blocks.length === 0) return;
    const max = Math.max(0, ...blocks.map((block) => block.scrollHeight));
    setContentMinHeight(max);
  }, [mode, content, images, frameCount]);

  return (
    <section>
      <div className="preview-head">
        <div className="preview-title-block">
          {onBack && (
            <button className="back-btn" onClick={onBack} title="返回首頁" aria-label="返回首頁">
              ←
            </button>
          )}
          <div>
            <h2>{storyTitle}</h2>
            <div className="preview-meta">
              {personName}
              {tags.length > 0 ? `・${tags.join("、")}` : ""}
            </div>
          </div>
        </div>
        <div className="preview-head-right">
          {actions}
          <div className="mode-switch">
            <button
              className={mode === "segmented" ? "active" : ""}
              onClick={() => setMode("segmented")}
            >
              分段式
            </button>
            <button
              className={mode === "overview" ? "active" : ""}
              onClick={() => setMode("overview")}
            >
              一覽式
            </button>
          </div>
        </div>
      </div>

      {mode === "segmented" ? (
        <div>
          <div className="bubble-row">
            {ordered.map((image, index) => (
              <button
                key={image.slot}
                className={`bubble${index === activeIndex ? " active" : ""}`}
                onClick={() => setActiveIndex(index)}
              >
                {index + 1}
              </button>
            ))}
          </div>
          <div className="split-preview">
            <div className="preview-image">
              {activeImage && (
                <StorageImage
                  path={activeImage.storagePath}
                  alt={activeImage.description || `圖片 ${activeImage.slot}`}
                />
              )}
            </div>
            <div className="story-text">
              <span className="segment-label">{SEGMENT_LABELS[activeSegment]}：</span>
              <p>{safeContent[activeSegment]}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="overview-layout" ref={overviewRef}>
          <div className="overview-cards">
            {ordered.map((image) => (
              <div className="overview-card" key={image.slot}>
                <div className="preview-image">
                  <StorageImage
                    path={image.storagePath}
                    alt={image.description || `圖片 ${image.slot}`}
                  />
                </div>
                <div
                  className="overview-card-content"
                  style={{ minHeight: contentMinHeight || undefined }}
                >
                  <span className="segment-label">{SEGMENT_LABELS[image.segment]}：</span>
                  <p>{safeContent[image.segment]}</p>
                </div>
              </div>
            ))}
          </div>
          <aside className="overview-side">
            {storyId ? (
              <CommentsPanel storyId={storyId} />
            ) : (
              <div className="comments-panel">
                <h3 className="panel-title">評論</h3>
                <div className="empty-state">歷史版本沒有即時評論</div>
              </div>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}
