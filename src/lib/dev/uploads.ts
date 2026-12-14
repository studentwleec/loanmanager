import "server-only";

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const EXTENSION: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

/** Guarda el logo en public/uploads y devuelve su URL relativa. */
export async function saveDevLogo(file: File): Promise<string> {
  const extension = EXTENSION[file.type];
  if (!extension) {
    throw new Error("El logo debe ser PNG, JPG, WEBP o SVG.");
  }
  const directory = path.join(process.cwd(), "public", "uploads");
  mkdirSync(directory, { recursive: true });
  const filename = `logo-${randomUUID()}.${extension}`;
  const bytes = Buffer.from(await file.arrayBuffer());
  writeFileSync(path.join(directory, filename), bytes);
  return `/uploads/${filename}`;
}
