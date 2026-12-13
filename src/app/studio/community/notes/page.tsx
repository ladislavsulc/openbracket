import type { Metadata } from "next";
import { NoteBuilder } from "@/components/studio/note-builder";

export const metadata: Metadata = { title: "Suggest a page note", robots: { index: false } };

export default function NotesPage() {
  return (
    <div className="discovery">
      <div className="site-width pb-16">
        <NoteBuilder />
      </div>
    </div>
  );
}
