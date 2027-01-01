"use client";
// Where next/image finds a picture on the GitHub Pages copy: scripts/copy.mjs makes a file for every address like this it
// finds in the pages, and for every photo in public/. "url" is for the script, and for PICTURE_SCRIPT in app/layout.js when a file is missing.
const base = process.env.NEXT_PUBLIC_COPY;
export default function copyImage({ src, width }) {
  const { pathname } = new URL(src.replace(base, ""), "https://own"); // ours start with the path the copy lives under
  return `${base}/img${pathname.replace(/\.\w+$/, "")}-${width}.webp?url=${encodeURIComponent(src)}`;
}
