export const pageApi = "/api/v1/contributions/pages";
export const noteStudio = "/studio/community/notes";
export const readNoteUrl = (path: string) => pageApi + "?page=" + encodeURIComponent(path);
export const noteLink = (path: string) => noteStudio + "?page=" + encodeURIComponent(path);
