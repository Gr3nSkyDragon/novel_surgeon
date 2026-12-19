import { base64ToBytes, bytesToBase64, type ProjectStore } from "./store";

export type LibraryProject = {
  id: string;
  title: string;
  folder: string;
  /** Milliseconds since the epoch of the newest file in the project. */
  updatedAt?: number;
  words?: number;
  chapters?: number;
};

export type LibraryListing = {
  root: string;
  projects: LibraryProject[];
};

export async function listLibrary(): Promise<LibraryListing> {
  return request<LibraryListing>("/api/library");
}

export async function createLibraryProject(title: string): Promise<LibraryProject> {
  return request<LibraryProject>("/api/library", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
}

export async function deleteLibraryProject(id: string): Promise<void> {
  await request(`/api/library/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function libraryStore(project: LibraryProject): ProjectStore {
  const root = `/api/library/${encodeURIComponent(project.id)}`;
  return {
    kind: "folder",
    label: project.title,
    async readText(file) {
      const result = await request<{ text: string | null }>(`${root}/text?path=${encodeURIComponent(file)}`);
      return result.text;
    },
    async writeText(file, contents) {
      await request(`${root}/text`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: file, contents }),
      });
    },
    async readBytes(file) {
      const result = await request<{ bytes: string | null }>(`${root}/bytes?path=${encodeURIComponent(file)}`);
      return result.bytes ? base64ToBytes(result.bytes) : null;
    },
    async writeBytes(file, contents) {
      await request(`${root}/bytes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: file, contents: bytesToBase64(contents) }),
      });
    },
    async remove(file) {
      await request(`${root}/file?path=${encodeURIComponent(file)}`, { method: "DELETE" });
    },
    async rename(from, to) {
      await request(`${root}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ from, to }),
      });
    },
    async list(dir) {
      const result = await request<{ files: string[] }>(`${root}/list?dir=${encodeURIComponent(dir)}`);
      return result.files;
    },
    urlFor(file) {
      return `${root}/raw?path=${encodeURIComponent(file)}`;
    },
  };
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  const body = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(body.error || "The projects folder could not be read.");
  return body;
}
