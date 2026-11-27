import { readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Verify declared media before build; a smaller accidental precache is not a valid release. */
export async function checkMediaFiles(clips, publicRoot = resolve("public")) {
  const ids = clips.map((clip) => clip.id);
  if (new Set(ids).size !== ids.length)
    throw new Error("短片ID重复，停止发布。");
  for (const clip of clips)
    for (const field of ["videoSrc", "posterSrc"]) {
      const expected = field === "videoSrc" ? "mp4" : "jpg";
      if (
        !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(clip.id) ||
        clip[field] !== `/media/${clip.id}.${expected}`
      )
        throw new Error(`媒体路径无效：${clip.id} ${field}`);
    }
  let bytes = 0;
  for (const clip of clips)
    for (const field of ["videoSrc", "posterSrc"]) {
      const path = join(publicRoot, clip[field].slice(1));
      let size, contents;
      try {
        const info = await stat(path);
        size = info.size;
        if (!info.isFile()) throw new Error("not-file");
        contents = await readFile(path);
      } catch {
        throw new Error(`缺少已声明媒体：${clip.id} ${clip[field]}`);
      }
      if (size < 1024) throw new Error(`媒体为空或过小：${clip.id} ${field}`);
      const valid =
        field === "videoSrc"
          ? contents.subarray(4, 8).toString() === "ftyp"
          : contents[0] === 0xff && contents[1] === 0xd8;
      if (!valid) throw new Error(`媒体格式不正确：${clip.id} ${field}`);
      bytes += size;
    }
  return { clips: clips.length, files: clips.length * 2, bytes };
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { createServer } = await import("vite");
  const server = await createServer({
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    appType: "custom",
  });
  try {
    const { allClips } = await server.ssrLoadModule(
      "/src/learning/content-registry.ts",
    );
    if (!Array.isArray(allClips) || !allClips.length)
      throw new Error("短片目录无法读取，停止构建。");
    const report = await checkMediaFiles(allClips);
    process.stdout.write(
      `Declared media verified: ${report.clips} clips, ${report.files} files, ${report.bytes.toLocaleString()} bytes\n`,
    );
  } finally {
    await server.close();
  }
}
