import { useState } from "react";
import type { StoryContent, StoryImage } from "../types";
import { SEGMENT_KEYS, SEGMENT_LABELS } from "../types";
import { StorageImage } from "./StorageImage";

interface StoryPreviewProps {
  personName: string;
  storyTitle: string;
  tags: string[];
  content: StoryContent;
  images: StoryImage[];
}

export function StoryPreview({
  personName,
  storyTitle,
  tags,
  content,
  images,
}: StoryPreviewProps) {
  const [mode, setMode] = useState<"segmented" | "overview">("segmented");
  const [activeIndex, setActiveIndex] = useState(0);

  const ordered = [...images].sort((a, b) => a.slot - b.slot);
  const activeImage = ordered[activeIndex];
  const activeSegment = activeImage?.segment ?? SEGMENT_KEYS[activeIndex];

  return (
    <section>
      <div className="preview-head">
        <div>
          <h2>{storyTitle}</h2>
          <div className="preview-meta">
            {personName}
            {tags.length > 0 ? `・${tags.join("、")}` : ""}
          </div>
        </div>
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
              <p>{content[activeSegment]}</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="overview-layout">
          <div className="overview-grid">
            {ordered.map((image) => (
              <div className="preview-image" key={image.slot}>
                <StorageImage
                  path={image.storagePath}
                  alt={image.description || `圖片 ${image.slot}`}
                />
              </div>
            ))}
          </div>
          <div className="overview-text">
            {SEGMENT_KEYS.map((segment) => (
              <div className="block" key={segment}>
                <span className="segment-label">{SEGMENT_LABELS[segment]}：</span>
                <p>{content[segment]}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
