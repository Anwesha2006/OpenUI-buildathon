import "server-only";
import { statSync } from "node:fs";
import { join } from "node:path";

function asset(file: string) {
  const info = statSync(join(process.cwd(), "public", "media", file), {
    throwIfNoEntry: false,
  });
  return info?.isFile() && info.size ? "/media/" + file : undefined;
}

export function gameplayMedia() {
  return {
    webm: asset("signal-room-demo.webm"),
    mp4: asset("signal-room-demo.mp4"),
    poster: asset("signal-room-poster.webp"),
  };
}
