"use client";
// Where next/image finds a picture on the GitHub Pages copy: scripts/copy.mjs makes a file for every address like this it
// finds in the pages. "url" is for the script, and for PICTURE_SCRIPT in app/layout.js when a file is missing.
export default function copyImage({ src, width }) {
  return `${process.env.NEXT_PUBLIC_COPY}/img${new URL(src).pathname.replace(/\.\w+$/, "")}-${width}.webp?url=${encodeURIComponent(src)}`;
}
