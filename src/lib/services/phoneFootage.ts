import { execFileSync } from "node:child_process";

export function cutPhoneFootage(source: string, output: string, variation: number) {
  const metadata = execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries",
    "stream=index:format=duration", "-of", "json", source,
  ], { encoding: "utf8", timeout: 15000 });
  const video = JSON.parse(metadata);
  const duration = Number(video.format?.duration);
  if (!video.streams?.length || !Number.isFinite(duration) || duration < 15) {
    throw new Error("Source footage must contain at least 15 seconds of readable video.");
  }

  const lengths = [3, 5, 4, 3];
  const window = duration / lengths.length;
  const fraction = [0.15, 0.35, 0.55, 0.75][variation] ?? 0.15;
  const inputs = lengths.flatMap((length, index) => {
    const start = Math.min(duration - length, index * window + Math.max(0, window - length) * fraction);
    return ["-ss", start.toFixed(3), "-t", String(length), "-i", source];
  });
  const filters = lengths.map((length, index) =>
    `[${index}:v]fps=30,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=${length},trim=duration=${length},setpts=PTS-STARTPTS[v${index}]`,
  );
  const segments = lengths.map((_, index) => `[v${index}]`).join("");
  execFileSync("ffmpeg", [
    "-v", "error", "-y", "-filter_complex_threads", "1", ...inputs,
    "-filter_complex", `${filters.join(";")};${segments}concat=n=4:v=1:a=0[out]`,
    "-map", "[out]", "-an", "-c:v", "libx264", "-threads", "2", "-preset", "fast", output,
  ], { timeout: 120000 });
}
