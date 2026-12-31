import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type DragEvent,
} from "react";
import { useNavigate, useParams } from "react-router-dom";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import { useAuth } from "../context/AuthContext";
import { ADMIN_EMAIL } from "../firebase";
import { CropModal } from "../components/CropModal";
import { StorageImage } from "../components/StorageImage";
import { parseImageFileName } from "../lib/imageFileName";
import { findBestMatch } from "../lib/imageMatching";
import { is16x9, loadImageFromFile, processImage, type ProcessedImage } from "../lib/imageProcessing";
import { parseWorkbookFile } from "../lib/excelParser";
import { diffStory } from "../lib/historyDiff";
import { hasCompleteContent } from "../lib/validation";
import {
  getStory,
  addHistory,
  getTags,
  saveTags,
  storiesCollection,
  updateStory,
} from "../services/firestoreService";
import {
  deleteStoryImages,
  uploadExcelIfNeeded,
  uploadStoryImage,
} from "../services/storageService";
import type {
  ExcelParseResult,
  FrameCount,
  ParsedStory,
  SegmentKey,
  StoryContent,
  StoryImage,
  StoryRecord,
  StorySnapshot,
} from "../types";
import { EMPTY_STORY_CONTENT, FRAME_SEGMENTS, SEGMENT_LABELS } from "../types";

const BUILT_IN_EXCEL_NAME = "故事演講家_升小銜接精英班_人物故事寫作進度追蹤表-v4.xlsx";
const BUILT_IN_EXCEL_PATH = "/data/story-source.xlsx";

interface DraftImage {
  slot: number;
  segment: SegmentKey;
  description: string;
  originalFileName: string;
  bigTopic: string;
  smallTopic: string;
  number: number | null;
  numberError: string | null;
  status: "processing" | "ready" | "error" | "needs_crop";
  existing?: StoryImage;
  file?: File;
  processed?: ProcessedImage;
  previewUrl?: string;
}

interface CropRequest {
  slot: number;
  file: File;
}

export function UploadPage() {
  const { storyId } = useParams<{ storyId: string }>();
  const editMode = Boolean(storyId);
  const navigate = useNavigate();
  const { user } = useAuth();
  const adminEmail = user?.email ?? ADMIN_EMAIL;

  const [frameCount, setFrameCount] = useState<FrameCount>(4);
  const [images, setImages] = useState<(DraftImage | null)[]>([null, null, null, null]);
  const [personName, setPersonName] = useState("");
  const [storyTitle, setStoryTitle] = useState("");
  const [category, setCategory] = useState("");
  const [content, setContent] = useState<StoryContent>(EMPTY_STORY_CONTENT);
  const [allTags, setAllTags] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [excelFileName, setExcelFileName] = useState("");
  const [builtInExcel, setBuiltInExcel] = useState(false);
  const [loadingBuiltInExcel, setLoadingBuiltInExcel] = useState(false);
  const [parseResult, setParseResult] = useState<ExcelParseResult | null>(null);
  const [matchingOpen, setMatchingOpen] = useState(false);
  const [matchedStory, setMatchedStory] = useState<ParsedStory | null>(null);
  const [cropRequest, setCropRequest] = useState<CropRequest | null>(null);
  const [draggedSlot, setDraggedSlot] = useState<number | null>(null);
  const [fileDragSlot, setFileDragSlot] = useState<number | null>(null);
  const [excelDragOver, setExcelDragOver] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingStory, setLoadingStory] = useState(editMode);
  const [toast, setToast] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [originalStory, setOriginalStory] = useState<StoryRecord | null>(null);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const batchInputRef = useRef<HTMLInputElement | null>(null);
  const excelInputRef = useRef<HTMLInputElement | null>(null);
  const frameSegments = FRAME_SEGMENTS[frameCount];

  const showToast = useCallback((kind: "success" | "error", text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  useEffect(() => {
    getTags()
      .then((tags) => setAllTags(tags))
      .catch(() => setAllTags([]));
  }, []);

  useEffect(() => {
    if (!storyId) return;
    getStory(storyId)
      .then((story) => {
        if (!story) {
          showToast("error", "找不到要編輯的故事");
          navigate("/");
          return;
        }
        setOriginalStory(story);
        const storyFrameCount: FrameCount = story.frameCount ?? 4;
        setFrameCount(storyFrameCount);
        setPersonName(story.personName);
        setStoryTitle(story.storyTitle);
        setCategory(story.category);
        setContent({ ...EMPTY_STORY_CONTENT, ...story.content });
        setSelectedTags(story.tags ?? []);
        setAllTags((prev) => mergeTags(prev, story.tags ?? []));
        setExcelFileName(story.sourceExcel?.fileName ?? "");
        setBuiltInExcel(story.sourceExcel?.storagePath === BUILT_IN_EXCEL_PATH);

        const next: (DraftImage | null)[] = Array.from(
          { length: storyFrameCount },
          () => null,
        );
        for (const image of story.images) {
          const index = image.slot - 1;
          if (index < 0 || index >= storyFrameCount) continue;
          const parsed = parseImageFileName(image.originalFileName, storyFrameCount);
          next[index] = {
            slot: image.slot,
            segment: image.segment,
            description: image.description,
            originalFileName: image.originalFileName,
            bigTopic: parsed.bigTopic,
            smallTopic: parsed.smallTopic,
            number: parsed.number,
            numberError: null,
            status: "ready",
            existing: image,
          };
        }
        setImages(next);
      })
      .catch((err) => showToast("error", err instanceof Error ? err.message : "讀取故事失敗"))
      .finally(() => setLoadingStory(false));
  }, [storyId, navigate, showToast]);

  function applyFrameCount(nextFrameCount: FrameCount): boolean {
    if (nextFrameCount === frameCount) return true;
    if (
      nextFrameCount < frameCount &&
      images.slice(nextFrameCount).some((image) => image !== null)
    ) {
      const ok = window.confirm(
        `切換為 ${nextFrameCount} 格會移除第 ${nextFrameCount + 1} 格起的圖片，確定嗎？`,
      );
      if (!ok) return false;
    }
    setFrameCount(nextFrameCount);
    setContent((prev) => {
      if (nextFrameCount >= 6) {
        return {
          ...prev,
          development1: prev.development1 || prev.development,
          turn1: prev.turn1 || prev.turn,
        };
      }
      return {
        ...prev,
        development: prev.development || prev.development1,
        turn: prev.turn || prev.turn1,
      };
    });
    setImages((prev) =>
      Array.from({ length: nextFrameCount }, (_, index) => {
        const image = prev[index] ?? null;
        if (!image) return null;
        return {
          ...image,
          slot: index + 1,
          segment: FRAME_SEGMENTS[nextFrameCount][index],
          numberError: null,
        };
      }),
    );
    setMatchedStory(null);
    return true;
  }

  function handleFiles(files: FileList | File[], preferredSlot?: number) {
    const accepted = Array.from(files).filter((file) =>
      /\.(jpe?g|png|webp)$/i.test(file.name),
    );
    if (accepted.length === 0) {
      showToast("error", "只支援 JPG / JPEG / PNG / WebP 圖片");
      return;
    }

    const working = [...images];
    for (const file of accepted) {
      const parsed = parseImageFileName(file.name, frameCount);
      let slot: number | null = preferredSlot ?? null;
      let numberError: string | null = null;

      if (slot === null && parsed.valid && parsed.number !== null) {
        const target = parsed.number - 1;
        if (working[target] === null) {
          slot = target;
        } else {
          const empty = working.findIndex((item) => item === null);
          if (empty === -1) {
            showToast("error", `${frameCount} 張圖片已滿，請先移除其中一張`);
            continue;
          }
          slot = empty;
          numberError = `圖片編號 ${parsed.number} 已被佔用，請手動確認位置`;
        }
      } else if (slot === null) {
        const empty = working.findIndex((item) => item === null);
        if (empty === -1) {
          showToast("error", `${frameCount} 張圖片已滿，請先移除其中一張`);
          continue;
        }
        slot = empty;
        numberError = parsed.error;
      }

      if (slot === null || working[slot] !== null) continue;

      const draft: DraftImage = {
        slot: slot + 1,
        segment: frameSegments[slot],
        description: parsed.description,
        originalFileName: file.name,
        bigTopic: parsed.bigTopic,
        smallTopic: parsed.smallTopic,
        number: parsed.number,
        numberError,
        status: "processing",
        file,
      };
      working[slot] = draft;
      prepareImage(slot, file, draft);
    }
    setImages([...working]);
  }

  async function prepareImage(slot: number, file: File, draft: DraftImage) {
    try {
      const loaded = await loadImageFromFile(file);
      if (!is16x9(loaded.naturalWidth, loaded.naturalHeight)) {
        setImages((prev) =>
          updateSlot(prev, slot, { ...draft, status: "needs_crop", file }),
        );
        setCropRequest({ slot: slot + 1, file });
        return;
      }
      const processed = await processImage(file);
      const previewUrl = URL.createObjectURL(processed.blob);
      setImages((prev) =>
        updateSlot(prev, slot, {
          ...draft,
          status: "ready",
          processed,
          previewUrl,
          numberError: draft.numberError,
        }),
      );
    } catch (err) {
      setImages((prev) =>
        updateSlot(prev, slot, { ...draft, status: "error", numberError: "圖片處理失敗" }),
      );
      showToast("error", err instanceof Error ? err.message : "圖片處理失敗");
    }
  }

  async function confirmCrop(crop: Parameters<typeof processImage>[1]) {
    if (!cropRequest) return;
    const { slot, file } = cropRequest;
    const index = slot - 1;
    const current = images[index];
    setCropRequest(null);
    if (!current) return;
    setImages((prev) => updateSlot(prev, index, { ...current, status: "processing" }));
    try {
      const processed = await processImage(file, crop);
      const previewUrl = URL.createObjectURL(processed.blob);
      setImages((prev) =>
        updateSlot(prev, index, {
          ...prev[index]!,
          status: "ready",
          processed,
          previewUrl,
        }),
      );
    } catch (err) {
      setImages((prev) => updateSlot(prev, index, { ...prev[index]!, status: "error" }));
      showToast("error", err instanceof Error ? err.message : "裁切失敗");
    }
  }

  function replaceImage(slot: number, file: File) {
    const index = slot - 1;
    const parsed = parseImageFileName(file.name, frameCount);
    const existing = images[index];
    const draft: DraftImage = {
      slot,
      segment: existing?.segment ?? frameSegments[index],
      description: parsed.description,
      originalFileName: file.name,
      bigTopic: parsed.bigTopic,
      smallTopic: parsed.smallTopic,
      number: parsed.number,
      numberError: parsed.error,
      status: "processing",
      file,
    };
    setImages((prev) => updateSlot(prev, index, draft));
    prepareImage(index, file, draft);
  }

  function removeImage(slot: number) {
    const index = slot - 1;
    setImages((prev) => updateSlot(prev, index, null));
  }

  function swapSlots(fromIndex: number, toIndex: number) {
    if (fromIndex === toIndex) return;
    setImages((prev) => {
      const next = [...prev];
      const a = next[fromIndex];
      const b = next[toIndex];
      next[fromIndex] = b ? { ...b, slot: fromIndex + 1, numberError: null } : null;
      next[toIndex] = a ? { ...a, slot: toIndex + 1, numberError: null } : null;
      return next;
    });
  }

  function assignSegment(slot: number, segment: SegmentKey) {
    setImages((prev) => {
      const next = [...prev];
      const currentIndex = slot - 1;
      const current = next[currentIndex];
      if (!current) return next;
      const holderIndex = next.findIndex((item) => item?.segment === segment);
      if (holderIndex !== -1 && next[holderIndex]) {
        next[holderIndex] = { ...next[holderIndex]!, segment: current.segment };
      }
      next[currentIndex] = { ...current, segment };
      return next;
    });
  }

  async function handleExcel(files: FileList | File[]) {
    const file = Array.from(files)[0];
    if (!file) return;
    if (!/\.xlsx$/i.test(file.name)) {
      showToast("error", "請上傳 .xlsx 檔案");
      return;
    }
    try {
      setBuiltInExcel(false);
      const result = await parseWorkbookFile(file);
      setExcelFile(file);
      setExcelFileName(file.name);
      setParseResult(result);
      if (result.warnings.length > 0) {
        showToast("error", `解析完成，但有警告：${result.warnings[0]}`);
      }
      autoMatch(result);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Excel 無法讀取，請重新上傳");
    }
  }

  async function loadBuiltInExcel() {
    setLoadingBuiltInExcel(true);
    try {
      const response = await fetch(import.meta.env.BASE_URL + "data/story-source.xlsx");
      if (!response.ok) throw new Error("內建 Excel 載入失敗");
      const blob = await response.blob();
      const file = new File([blob], BUILT_IN_EXCEL_NAME, {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const result = await parseWorkbookFile(file);
      setBuiltInExcel(true);
      setExcelFile(file);
      setExcelFileName(BUILT_IN_EXCEL_NAME);
      setParseResult(result);
      if (result.warnings.length > 0) {
        showToast("error", `解析完成，但有警告：${result.warnings[0]}`);
      }
      autoMatch(result);
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "內建 Excel 載入失敗");
    } finally {
      setLoadingBuiltInExcel(false);
    }
  }

  function autoMatch(result: ExcelParseResult) {
    const currentImages = images.filter((image) => image !== null) as DraftImage[];
    if (result.stories.length === 0) {
      setMatchingOpen(true);
      return;
    }
    const resolved: ParsedStory[] = [];
    for (const image of currentImages) {
      const match = findBestMatch(image, result.stories);
      if (match.unique && match.story) resolved.push(match.story);
    }
    const unique = resolved.filter(
      (story, index, all) =>
        all.findIndex(
          (item) => item.storyTitle === story.storyTitle && item.personName === story.personName,
        ) === index,
    );
    if (unique.length === 1) {
      selectStory(unique[0]);
      setMatchingOpen(false);
    } else if (unique.length > 1) {
      selectStory(unique[0]);
      setMatchingOpen(true);
      showToast("error", "有多個可能的匹配結果，請手動確認");
    } else {
      setMatchingOpen(true);
    }
  }

  function selectStory(story: ParsedStory) {
    if (story.frameCount !== frameCount) {
      const ok = applyFrameCount(story.frameCount);
      if (!ok) return;
    }
    setMatchedStory(story);
    setPersonName(story.personName);
    setStoryTitle(story.storyTitle);
    setCategory(story.category);
    setContent({ ...EMPTY_STORY_CONTENT, ...story.content });
    setMatchingOpen(false);
  }

  function addTag() {
    const value = newTag.trim();
    if (!value) return;
    const normalized = value.replace(/\s+/g, "").toLowerCase();
    if (allTags.some((tag) => tag.replace(/\s+/g, "").toLowerCase() === normalized)) {
      setSelectedTags((prev) => (prev.includes(value) ? prev : [...prev, value]));
      setNewTag("");
      return;
    }
    const next = [...allTags, value];
    setAllTags(next);
    setSelectedTags((prev) => [...prev, value]);
    setNewTag("");
    saveTags(next).catch(() => showToast("error", "儲存 Tag 失敗"));
  }

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  }

  function validateForPublish(): string[] {
    const errors: string[] = [];
    if (!personName.trim()) errors.push("缺少人物名稱");
    if (!storyTitle.trim()) errors.push("缺少故事標題");
    if (!hasCompleteContent(content, frameCount)) {
      errors.push(`故事內容不完整（需要 ${frameSegments.map((key) => SEGMENT_LABELS[key]).join("、")}）`);
    }
    const present = images.filter((image) => image !== null) as DraftImage[];
    if (present.length !== frameCount) {
      errors.push(`需要 ${frameCount} 張圖片（目前 ${present.length} 張）`);
    }
    if (present.some((image) => image.status !== "ready")) errors.push("仍有圖片尚未處理完成");
    const segments = new Set(present.map((image) => image.segment));
    if (segments.size !== frameCount) {
      errors.push(`${frameCount} 張圖片必須各自對應不同段落`);
    }
    if (frameSegments.some((segment) => !segments.has(segment))) {
      errors.push("圖片段落對應不完整");
    }
    if (present.some((image) => image.numberError)) {
      errors.push("有圖片編號重複或無法辨識，請手動調整位置");
    }
    return errors;
  }

  async function save(status: "draft" | "published") {
    if (status === "published") {
      const errors = validateForPublish();
      if (errors.length > 0) {
        showToast("error", errors.join("；"));
        return;
      }
    }

    const present = images.filter((image) => image !== null) as DraftImage[];
    const newVersion = editMode && originalStory ? originalStory.version + 1 : 1;
    const targetStoryId = storyId ?? doc(storiesCollection).id;
    setSaving(true);
    try {
      const finalImages: StoryImage[] = [];
      for (const draft of present) {
        if (draft.processed) {
          const storagePath = await uploadStoryImage(
            targetStoryId,
            newVersion,
            draft.slot,
            draft.processed.blob,
          );
          finalImages.push({
            slot: draft.slot,
            segment: draft.segment,
            description: draft.description,
            originalFileName: draft.originalFileName,
            storagePath,
            mimeType: "image/webp",
            width: draft.processed.width,
            height: draft.processed.height,
            sizeBytes: draft.processed.blob.size,
          });
        } else if (draft.existing) {
          finalImages.push({ ...draft.existing, segment: draft.segment, description: draft.description });
        }
      }

      let sourceExcel = originalStory?.sourceExcel;
      if (excelFile && !builtInExcel) {
        const uploaded = await uploadExcelIfNeeded(excelFile);
        sourceExcel = {
          fileName: excelFile.name,
          sheetName: parseResult?.usedSheetName ?? "",
          storagePath: uploaded.storagePath,
        };
      } else if (builtInExcel && parseResult) {
        sourceExcel = {
          fileName: BUILT_IN_EXCEL_NAME,
          sheetName: parseResult.usedSheetName ?? "",
          storagePath: BUILT_IN_EXCEL_PATH,
        };
      }

      const now = serverTimestamp();
      const baseData = {
        schemaVersion: 1,
        frameCount,
        personName: personName.trim(),
        storyTitle: storyTitle.trim(),
        category: category.trim(),
        tags: selectedTags,
        content,
        images: finalImages,
        status,
        version: newVersion,
        isDeleted: false,
        checked: false,
        updatedAt: now,
        updatedBy: adminEmail,
      };
      const dataForFirestore: Record<string, unknown> = {
        ...baseData,
        ...(sourceExcel ? { sourceExcel } : {}),
      };
      const snapshot: StorySnapshot = {
        frameCount: baseData.frameCount,
        personName: baseData.personName,
        storyTitle: baseData.storyTitle,
        category: baseData.category,
        tags: baseData.tags,
        content: baseData.content,
        images: baseData.images,
      };

      if (!editMode) {
        await setDoc(doc(storiesCollection, targetStoryId), {
          ...dataForFirestore,
          createdAt: now,
          createdBy: adminEmail,
        });
        await addHistory(targetStoryId, {
          type: "UPLOAD",
          version: 1,
          summary: "首次上傳",
          changedFields: [],
          snapshot,
          createdAt: now,
          createdBy: adminEmail,
        });
      } else {
        const before = originalStory
          ? {
              frameCount: originalStory.frameCount ?? 4,
              personName: originalStory.personName,
              storyTitle: originalStory.storyTitle,
              category: originalStory.category,
              tags: originalStory.tags,
              content: originalStory.content,
              images: originalStory.images,
            }
          : snapshot;
        const after = snapshot;
        const diff = diffStory(before, after);
        if (diff.changedFields.length === 0 && !excelFile) {
          showToast("success", "沒有變更");
          return;
        }
        await updateStory(targetStoryId, {
          frameCount: baseData.frameCount,
          personName: baseData.personName,
          storyTitle: baseData.storyTitle,
          category: baseData.category,
          tags: baseData.tags,
          content: baseData.content,
          images: baseData.images,
          ...(sourceExcel ? { sourceExcel } : {}),
          status: baseData.status,
          version: baseData.version,
          updatedAt: baseData.updatedAt,
          updatedBy: baseData.updatedBy,
        });
        await addHistory(targetStoryId, {
          type: "EDIT",
          version: newVersion,
          summary: diff.summary,
          changedFields: diff.changedFields,
          snapshot,
          createdAt: now,
          createdBy: adminEmail,
        });
      }
      navigate(`/story/${targetStoryId}`);
    } catch (err) {
      if (!editMode) {
        await deleteStoryImages(targetStoryId).catch(() => undefined);
      }
      showToast("error", err instanceof Error ? err.message : "儲存失敗，請重試");
    } finally {
      setSaving(false);
    }
  }

  if (loadingStory) {
    return <div className="page-loading">載入中…</div>;
  }

  return (
    <>
      <header className="app-header">
        <h1>{editMode ? "編輯故事" : "Upload"}</h1>
        <div className="header-actions">
          <button className="btn btn-ghost" onClick={() => navigate(-1)}>返回</button>
          <button className="btn btn-secondary" disabled={saving} onClick={() => save("draft")}>
            {saving ? "儲存中…" : "儲存草稿"}
          </button>
          <button className="btn" disabled={saving} onClick={() => save("published")}>
            {saving ? "發布中…" : "發布故事"}
          </button>
        </div>
      </header>

      <main className="page">
        <div className="upload-layout">
          <div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                flexWrap: "wrap",
                marginBottom: 12,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <h3 className="panel-title" style={{ margin: 0 }}>圖片上傳</h3>
                <div className="mode-switch" style={{ padding: 2 }}>
                  <button
                    className={frameCount === 4 ? "active" : ""}
                    onClick={() => applyFrameCount(4)}
                  >
                    四格
                  </button>
                  <button
                    className={frameCount === 6 ? "active" : ""}
                    onClick={() => applyFrameCount(6)}
                  >
                    六格
                  </button>
                  <button
                    className={frameCount === 8 ? "active" : ""}
                    onClick={() => applyFrameCount(8)}
                  >
                    八格
                  </button>
                </div>
              </div>
              <button
                className="btn btn-secondary"
                onClick={() => batchInputRef.current?.click()}
              >
                批次選擇{frameCount === 4 ? "四" : frameCount === 6 ? "六" : "八"}張
              </button>
              <input
                ref={batchInputRef}
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp"
                hidden
                onChange={(event) => {
                  if (event.target.files?.length) {
                    handleFiles(event.target.files);
                  }
                  event.target.value = "";
                }}
              />
            </div>
            <div className="image-grid">
              {images.map((image, index) => {
                const slot = index + 1;
                return (
                  <div
                    key={slot}
                    className={`image-slot${image ? "" : " empty"}${fileDragSlot === index ? " file-over" : ""}${draggedSlot === index && fileDragSlot === null ? " dragover" : ""}`}
                    draggable={image !== null}
                    onDragStart={() => setDraggedSlot(index)}
                    onDragEnd={() => {
                      setDraggedSlot(null);
                      setFileDragSlot(null);
                    }}
                    onDragEnter={(event) => {
                      if (dragHasFiles(event)) {
                        event.preventDefault();
                        setFileDragSlot(index);
                      }
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      if (dragHasFiles(event)) {
                        setFileDragSlot(index);
                      } else if (draggedSlot !== null && draggedSlot !== index) {
                        setDraggedSlot(index);
                      }
                    }}
                    onDragLeave={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                        setFileDragSlot(null);
                      }
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (dragHasFiles(event)) {
                        setFileDragSlot(null);
                        handleFiles(event.dataTransfer.files, index);
                      } else if (draggedSlot !== null) {
                        swapSlots(draggedSlot, index);
                      }
                      setDraggedSlot(null);
                    }}
                    onClick={() => {
                      if (!image) inputRefs.current[index]?.click();
                    }}
                  >
                    <span className="slot-number">{slot}</span>
                    {image ? (
                      <>
                        {image.previewUrl ? (
                          <img src={image.previewUrl} alt={image.description} />
                        ) : image.existing ? (
                          <StorageImage path={image.existing.storagePath} alt={image.description} />
                        ) : (
                          <div className="slot-empty">{image.status === "processing" ? "處理中…" : "準備中…"}</div>
                        )}
                        <div className="slot-actions">
                          <button
                            title="重新上傳"
                            onClick={(event) => {
                              event.stopPropagation();
                              inputRefs.current[index]?.click();
                            }}
                          >
                            ↻
                          </button>
                          <button
                            title="移除"
                            onClick={(event) => {
                              event.stopPropagation();
                              removeImage(slot);
                            }}
                          >
                            ✕
                          </button>
                        </div>
                        {image.numberError && (
                          <div className="slot-warning">{image.numberError}</div>
                        )}
                      </>
                    ) : (
                      <div className="slot-empty">＋</div>
                    )}
                    <input
                      ref={(el) => {
                        inputRefs.current[index] = el;
                      }}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      hidden
                      onChange={(event) => {
                        if (event.target.files?.length) {
                          if (image) replaceImage(slot, event.target.files[0]);
                          else handleFiles(event.target.files, index);
                        }
                        event.target.value = "";
                      }}
                    />
                  </div>
                );
              })}
            </div>

            <div className="panel excel-card">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 12,
                }}
              >
                <h3 className="panel-title" style={{ margin: 0 }}>Excel 上傳</h3>
                <button
                  className="btn btn-secondary"
                  disabled={loadingBuiltInExcel}
                  onClick={loadBuiltInExcel}
                >
                  {loadingBuiltInExcel ? "載入中…" : "使用內建 Excel"}
                </button>
              </div>
              {excelFileName ? (
                <div className="excel-status">
                  <div>
                    <strong>{excelFileName}</strong>
                    <div style={{ color: "var(--success)" }}>
                      {builtInExcel ? "內建 Excel" : "上傳成功"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className="btn btn-secondary"
                      onClick={() => excelInputRef.current?.click()}
                    >
                      重新上傳
                    </button>
                    <button
                      className="btn btn-ghost"
                      onClick={() => {
                        setExcelFile(null);
                        setExcelFileName("");
                        setBuiltInExcel(false);
                        setParseResult(null);
                        setMatchedStory(null);
                        setOriginalStory((prev) =>
                          prev ? { ...prev, sourceExcel: undefined } : prev,
                        );
                      }}
                    >
                      移除
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={`dropzone${excelDragOver ? " dragover" : ""}`}
                  onClick={() => excelInputRef.current?.click()}
                  onDragEnter={(event) => {
                    event.preventDefault();
                    setExcelDragOver(true);
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setExcelDragOver(true);
                  }}
                  onDragLeave={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                      setExcelDragOver(false);
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setExcelDragOver(false);
                    handleExcel(event.dataTransfer.files);
                  }}
                >
                  ＋ 上傳 Excel（.xlsx）
                </div>
              )}
              <input
                ref={(el) => {
                  excelInputRef.current = el;
                }}
                type="file"
                accept=".xlsx"
                hidden
                onChange={(event) => {
                  if (event.target.files?.length) handleExcel(event.target.files);
                  event.target.value = "";
                }}
              />
            </div>

            <div className="match-panel">
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <strong>故事資料</strong>
                {parseResult && parseResult.stories.length > 0 && (
                  <button className="btn btn-secondary" onClick={() => setMatchingOpen(true)}>
                    手動匹配
                  </button>
                )}
              </div>
              {matchedStory && (
                <div style={{ color: "var(--muted)", marginTop: 6 }}>
                  已匹配：{matchedStory.personName} / {matchedStory.storyTitle}
                </div>
              )}
              {matchingOpen && parseResult && (
                <MatchingPanel
                  parseResult={parseResult}
                  selected={matchedStory}
                  onSelect={selectStory}
                  onClose={() => setMatchingOpen(false)}
                />
              )}
              <div className="match-grid" style={{ marginTop: 14 }}>
                <div className="field">
                  <label>人物名稱</label>
                  <input value={personName} onChange={(event) => setPersonName(event.target.value)} />
                </div>
                <div className="field">
                  <label>故事標題</label>
                  <input value={storyTitle} onChange={(event) => setStoryTitle(event.target.value)} />
                </div>
              </div>
              <div className="field">
                <label>細分類別</label>
                <input value={category} onChange={(event) => setCategory(event.target.value)} />
              </div>
              <div className="match-grid">
                {frameSegments.map((segment) => (
                  <div className="field" key={segment}>
                    <label>{SEGMENT_LABELS[segment]}</label>
                    <textarea
                      rows={3}
                      value={content[segment]}
                      onChange={(event) =>
                        setContent((prev) => ({ ...prev, [segment]: event.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>
            </div>

            {images.some((image) => image !== null) && (
              <div className="panel" style={{ marginTop: 18 }}>
                <h3 className="panel-title">圖片與段落對應</h3>
                <div
                  className="segment-grid"
                  style={{ gridTemplateColumns: `repeat(${frameCount === 6 ? 3 : 4}, 1fr)` }}
                >
                  {images.map((image, index) => (
                    <div className="segment-box" key={index + 1}>
                      <label>圖片 {index + 1}</label>
                      <select
                        value={image?.segment ?? frameSegments[index]}
                        disabled={!image}
                        onChange={(event) =>
                          assignSegment(index + 1, event.target.value as SegmentKey)
                        }
                      >
                        {frameSegments.map((segment) => (
                          <option value={segment} key={segment}>
                            {SEGMENT_LABELS[segment]}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="panel">
            <h3 className="panel-title">Tag List</h3>
            <div className="tag-input-row">
              <input
                value={newTag}
                placeholder="輸入 Tag"
                onChange={(event) => setNewTag(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    addTag();
                  }
                }}
              />
              <button className="btn" onClick={addTag}>＋</button>
            </div>
            <div className="tag-list">
              {allTags.map((tag) => (
                <button
                  key={tag}
                  className={`pill${selectedTags.includes(tag) ? " active" : ""}`}
                  onClick={() => toggleTag(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>

      {cropRequest && (
        <CropModal
          file={cropRequest.file}
          onCancel={() => {
            setCropRequest(null);
            const index = cropRequest.slot - 1;
            const original = originalStory?.images.find((item) => item.slot === cropRequest.slot);
            if (original) {
              const parsed = parseImageFileName(original.originalFileName, frameCount);
              setImages((prev) =>
                updateSlot(prev, index, {
                  slot: original.slot,
                  segment: original.segment,
                  description: original.description,
                  originalFileName: original.originalFileName,
                  bigTopic: parsed.bigTopic,
                  smallTopic: parsed.smallTopic,
                  number: parsed.number,
                  numberError: null,
                  status: "ready",
                  existing: original,
                }),
              );
            } else {
              setImages((prev) => updateSlot(prev, index, null));
            }
          }}
          onConfirm={confirmCrop}
        />
      )}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
    </>
  );
}

function MatchingPanel({
  parseResult,
  selected,
  onSelect,
  onClose,
}: {
  parseResult: ExcelParseResult;
  selected: ParsedStory | null;
  onSelect: (story: ParsedStory) => void;
  onClose: () => void;
}) {
  const [personFilter, setPersonFilter] = useState(selected?.personName ?? "");
  const persons = uniquePersons(parseResult.stories);
  const filtered = personFilter
    ? parseResult.stories.filter((story) => story.personName === personFilter)
    : parseResult.stories;

  return (
    <div className="match-panel">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <strong>手動匹配</strong>
        <button className="icon-btn" onClick={onClose}>✕</button>
      </div>
      <div className="match-grid">
        <div className="field">
          <label>人物名稱</label>
          <select
            value={personFilter}
            onChange={(event) => {
              setPersonFilter(event.target.value);
              onSelect(parseResult.stories.find((story) => story.personName === event.target.value) ?? parseResult.stories[0]);
            }}
          >
            <option value="">選擇人物</option>
            {persons.map((person) => (
              <option value={person} key={person}>{person}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label>故事標題</label>
          <select
            value={selected?.storyTitle ?? ""}
            onChange={(event) => {
              const story = parseResult.stories.find((item) => item.storyTitle === event.target.value);
              if (story) onSelect(story);
            }}
          >
            <option value="">選擇故事</option>
            {filtered.map((story) => (
              <option value={story.storyTitle} key={`${story.personName}-${story.storyTitle}`}>
                {story.storyTitle}
              </option>
            ))}
          </select>
        </div>
      </div>
      {selected && (
        <div className="segment-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
          {FRAME_SEGMENTS[selected.frameCount ?? 4].map((segment) => (
            <div key={segment}>
              <strong>{SEGMENT_LABELS[segment]}：</strong>
              <span>{selected.content[segment]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function updateSlot(
  prev: (DraftImage | null)[],
  index: number,
  value: DraftImage | null,
): (DraftImage | null)[] {
  const next = [...prev];
  next[index] = value;
  return next;
}

function mergeTags(existing: string[], incoming: string[]): string[] {
  const result = [...existing];
  for (const tag of incoming) {
    const normalized = tag.replace(/\s+/g, "").toLowerCase();
    if (!result.some((item) => item.replace(/\s+/g, "").toLowerCase() === normalized)) {
      result.push(tag);
    }
  }
  return result;
}

function uniquePersons(stories: ParsedStory[]): string[] {
  return Array.from(new Set(stories.map((story) => story.personName)));
}

function dragHasFiles(event: DragEvent<HTMLElement>): boolean {
  return Array.from(event.dataTransfer.types).includes("Files");
}

