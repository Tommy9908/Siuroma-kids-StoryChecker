import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { db, ADMIN_EMAIL } from "../firebase";
import { EMPTY_STORY_CONTENT } from "../types";
import type {
  HistoryRecord,
  StoryRecord,
} from "../types";

export const STORIES_COLLECTION = "story_gallery_stories";
export const CONFIG_COLLECTION = "story_gallery_config";
export const CONFIG_DOC = "settings";

export const storiesCollection = collection(db, STORIES_COLLECTION);

function normalizeStoryRecord(id: string, data: Record<string, unknown>): StoryRecord {
  const raw = data as Partial<StoryRecord>;
  return {
    ...(raw as StoryRecord),
    id,
    frameCount: raw.frameCount ?? 4,
    content: { ...EMPTY_STORY_CONTENT, ...(raw.content ?? {}) },
  };
}

export interface StoryPage {
  stories: StoryRecord[];
  lastDocId: string | null;
  hasMore: boolean;
}

export async function getTags(): Promise<string[]> {
  const ref = doc(db, CONFIG_COLLECTION, CONFIG_DOC);
  const snapshot = await getDoc(ref);
  if (!snapshot.exists()) return [];
  const data = snapshot.data() as { tags?: string[] };
  return Array.isArray(data.tags) ? data.tags : [];
}

export async function saveTags(tags: string[]): Promise<void> {
  const ref = doc(db, CONFIG_COLLECTION, CONFIG_DOC);
  await setDoc(
    ref,
    {
      tags,
      timezone: "Asia/Hong_Kong",
      schemaVersion: 1,
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
}

export async function fetchStoriesPage(
  pageSize = 20,
  startAfterId?: string | null,
): Promise<StoryPage> {
  let q = query(storiesCollection, orderBy("updatedAt", "desc"), limit(pageSize + 1));
  if (startAfterId) {
    const startDoc = await getDoc(doc(db, STORIES_COLLECTION, startAfterId));
    if (startDoc.exists()) {
      q = query(
        storiesCollection,
        orderBy("updatedAt", "desc"),
        startAfter(startDoc),
        limit(pageSize + 1),
      );
    }
  }
  const snapshot = await getDocs(q);
  return snapshotToPage(
    snapshot.docs.map((d) => normalizeStoryRecord(d.id, d.data())),
    pageSize,
  );
}

export async function fetchStoriesByTags(
  tags: string[],
  maxResults = 500,
): Promise<StoryRecord[]> {
  if (tags.length === 0) {
    const snapshot = await getDocs(
      query(storiesCollection, orderBy("updatedAt", "desc"), limit(maxResults)),
    );
    return snapshot.docs.map((d) => normalizeStoryRecord(d.id, d.data()));
  }

  const snapshot = await getDocs(
    query(
      storiesCollection,
      where("tags", tags.length === 1 ? "array-contains" : "array-contains-any", tags.length === 1 ? tags[0] : tags.slice(0, 10)),
      limit(maxResults),
    ),
  );
  const stories = snapshot.docs.map((d) => normalizeStoryRecord(d.id, d.data()));
  return stories.sort((a, b) => timestampMillis(b.updatedAt) - timestampMillis(a.updatedAt));
}

function timestampMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "object" && value !== null) {
    const candidate = value as { toMillis?: () => number; seconds?: number };
    if (typeof candidate.toMillis === "function") return candidate.toMillis();
    if (typeof candidate.seconds === "number") return candidate.seconds * 1000;
  }
  return Number(value) || 0;
}

function snapshotToPage(
  stories: StoryRecord[],
  pageSize: number,
): StoryPage {
  const hasMore = stories.length > pageSize;
  const page = hasMore ? stories.slice(0, pageSize) : stories;
  return {
    stories: page,
    lastDocId: page.length > 0 ? page[page.length - 1].id ?? null : null,
    hasMore,
  };
}

export async function getStory(storyId: string): Promise<StoryRecord | null> {
  const snapshot = await getDoc(doc(db, STORIES_COLLECTION, storyId));
  if (!snapshot.exists()) return null;
  return normalizeStoryRecord(snapshot.id, snapshot.data());
}

export async function createStory(data: Omit<StoryRecord, "id">): Promise<string> {
  const ref = doc(storiesCollection);
  await setDoc(ref, data);
  return ref.id;
}

export async function updateStory(storyId: string, data: Partial<StoryRecord>): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId), data);
}

export async function touchStoryUpdatedAt(storyId: string): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId), {
    updatedAt: serverTimestamp(),
  });
}

export async function addHistory(
  storyId: string,
  event: Omit<HistoryRecord, "id">,
): Promise<void> {
  const historyRef = collection(db, STORIES_COLLECTION, storyId, "history");
  await addDoc(historyRef, event);
}

export async function updateHistoryChecked(
  storyId: string,
  eventId: string,
  checked: boolean,
): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId, "history", eventId), {
    checked,
  });
}

export async function deleteHistoryEvent(
  storyId: string,
  eventId: string,
): Promise<void> {
  await deleteDoc(doc(db, STORIES_COLLECTION, storyId, "history", eventId));
}

export async function setStoryHasUncheckedComments(
  storyId: string,
  hasUnchecked: boolean,
): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId), {
    hasUncheckedComments: hasUnchecked,
    updatedAt: serverTimestamp(),
  });
}

export async function setStoryChecked(
  storyId: string,
  checked: boolean,
): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId), { checked });
}

export async function publishStory(storyId: string): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId), {
    status: "published",
    updatedAt: serverTimestamp(),
  });
}

export async function hasUncheckedComment(storyId: string): Promise<boolean> {
  const historyRef = collection(db, STORIES_COLLECTION, storyId, "history");
  const snapshot = await getDocs(query(historyRef, where("type", "==", "COMMENT")));
  return snapshot.docs.some((item) => item.data().checked !== true);
}

export async function setStoryUncheckedFlagOnly(
  storyId: string,
  value: boolean,
): Promise<void> {
  await updateDoc(doc(db, STORIES_COLLECTION, storyId), {
    hasUncheckedComments: value,
  });
}

export async function listHistory(storyId: string): Promise<HistoryRecord[]> {
  const historyRef = collection(db, STORIES_COLLECTION, storyId, "history");
  const snapshot = await getDocs(query(historyRef, orderBy("createdAt", "desc")));
  return snapshot.docs.map((d) => {
    const record = { id: d.id, ...d.data() } as HistoryRecord;
    if (record.snapshot) {
      record.snapshot = {
        ...record.snapshot,
        frameCount: record.snapshot.frameCount ?? 4,
        content: { ...EMPTY_STORY_CONTENT, ...record.snapshot.content },
      };
    }
    return record;
  });
}

export async function deleteStoryFully(storyId: string): Promise<void> {
  const historyRef = collection(db, STORIES_COLLECTION, storyId, "history");
  const historySnapshot = await getDocs(historyRef);
  const batch = writeBatch(db);
  historySnapshot.docs.forEach((historyDoc) => {
    batch.delete(historyDoc.ref);
  });
  batch.delete(doc(db, STORIES_COLLECTION, storyId));
  await batch.commit();
}

export function historyCreatedBy(email?: string): string {
  return email ?? ADMIN_EMAIL;
}
