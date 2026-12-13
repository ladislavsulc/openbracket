"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { PageData, ViewName } from "@/lib/public-views";

let parsed: PageData<ViewName> | undefined;
const subscribe = () => () => {};
const atBuild = () => null;
function read() {
  if (parsed) return parsed;
  const node = document.getElementById("ob-page-data");
  if (!node?.textContent) return null;
  parsed ??= JSON.parse(node.textContent);
  return parsed;
}

// Ordinary Next responses and current prerenders have no bootstrap data. The
// server and first hydration see the same markup in both modes.
export function useCurrentPage<K extends ViewName>(view: K): PageData<K> | null {
  const data = useSyncExternalStore(subscribe, read, atBuild);
  useEffect(() => {
    if (!data || data.view !== view) return;
    if (!data.title && !data.description && !data.canonical) return;
    // The edge updates the HTML before streaming it. Next can subsequently
    // hydrate its metadata boundary *after* the visible route is mounted.
    // Keep that late template update from replacing the current D1 values.
    const { title, description, canonical, image } = data;
    function unique(selector: string) {
      const nodes = document.head.querySelectorAll(selector);
      // React may insert a second link when the Worker has updated its href.
      // Keep React's last node so subsequent unmounts still have their owner.
      for (let i = 0; i < nodes.length - 1; i++) nodes[i].remove();
      return nodes[nodes.length - 1];
    }
    function write(selector: string, key: string, value: string) {
      const node = unique(selector);
      if (node && node.getAttribute(key) !== value) node.setAttribute(key, value);
    }
    function sync() {
      if (title) {
        const label = title + " · OpenBracket";
        unique("title");
        if (document.title !== label) document.title = label;
        write('meta[property="og:title"]', "content", label);
        write('meta[name="twitter:title"]', "content", label);
      }
      if (image) {
        for (const [key, val] of [
          ["image", image.url],
          ["image:alt", image.alt],
        ]) {
          write('meta[property="og:' + key + '"]', "content", val);
          write('meta[name="twitter:' + key + '"]', "content", val);
        }
      }
      if (canonical) {
        const url = "https://openbrackets.org" + canonical;
        write('link[rel="canonical"]', "href", url);
        write('meta[property="og:url"]', "content", url);
      }
      if (description) {
        write('meta[name="description"]', "content", description);
        write('meta[property="og:description"]', "content", description);
        write('meta[name="twitter:description"]', "content", description);
      }
    }
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.head, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["href", "content"],
    });
    return () => observer.disconnect();
  }, [data, view]);
  return data?.view === view ? (data as PageData<K>) : null;
}

export function Opening({ label }: { label: string }) {
  return (
    <div className="site-width space-y-4 py-10" data-ob-template="">
      <p className="text-sm text-pewter" role="status">
        Loading {label}…
      </p>
      <div aria-hidden className="h-28 rounded-xl bg-surface motion-safe:animate-pulse" />
      <div aria-hidden className="h-10 w-2/3 rounded-lg bg-surface motion-safe:animate-pulse" />
      <noscript>
        <a className="text-amber underline" href="?render=server">
          Read the HTML version
        </a>
      </noscript>
    </div>
  );
}
