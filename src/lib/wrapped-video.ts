/**
 * Turns the story into video files in the browser: one video of the whole story, or one clip
 * per slide (Instagram posts each picked clip as its own story item). With WebCodecs (Chrome,
 * Edge, Safari 17+, Firefox 130+) it encodes H.264 into MP4 faster than real time, which
 * Instagram and WhatsApp take as is; otherwise it records the canvas in real time.
 */
import { drawFrame, FPS, H, totalDuration, W, type Slide } from './wrapped-render';

export type VideoMode = 'one' | 'slides';
export type VideoResult = { files: File[] } | { error: 'unsupported' };
type Encoder = (
  draw: (t: number) => void,
  duration: number,
  name: string,
  onProgress: (p: number) => void,
) => Promise<File>;

/** A clip holds its slide's last frame this long, so the number can be read before it cuts. */
const CLIP_HOLD_S = 1;

export async function renderVideo(
  slides: Slide[],
  name: string,
  mode: VideoMode,
  onProgress: (p: number) => void,
): Promise<VideoResult> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { error: 'unsupported' };
  const encode = (await webCodecsEncoder(canvas)) ?? recorderEncoder(canvas);
  if (!encode) return { error: 'unsupported' };

  if (mode === 'one') {
    const file = await encode((t) => drawFrame(ctx, slides, t), totalDuration(slides), name, onProgress);
    return { files: [file] };
  }
  // Each clip starts on its own slide: no swipe from the one before.
  const total = slides.reduce((s, x) => s + x.dur + CLIP_HOLD_S, 0);
  const files: File[] = [];
  let done = 0;
  for (const [i, sl] of slides.entries()) {
    const dur = sl.dur + CLIP_HOLD_S;
    files.push(
      await encode(
        (t) => sl.draw(ctx, Math.min(t, sl.dur)),
        dur,
        `${name}-${String(i + 1).padStart(2, '0')}-${sl.id}`,
        (p) => onProgress((done + p * dur) / total),
      ),
    );
    done += dur;
  }
  return { files };
}

async function webCodecsEncoder(canvas: HTMLCanvasElement): Promise<Encoder | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  const mb = await import('mediabunny');
  if (!(await mb.canEncodeVideo('avc', { width: W, height: H, bitrate: mb.QUALITY_HIGH }))) return null;
  return async (draw, duration, name, onProgress) => {
    const output = new mb.Output({
      format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }),
      target: new mb.BufferTarget(),
    });
    const source = new mb.CanvasSource(canvas, { codec: 'avc', bitrate: mb.QUALITY_HIGH, keyFrameInterval: 2 });
    output.addVideoTrack(source, { frameRate: FPS });
    await output.start();
    const frames = Math.ceil(duration * FPS);
    for (let i = 0; i < frames; i++) {
      draw(i / FPS);
      await source.add(i / FPS, 1 / FPS);
      if (i % 10 === 0) onProgress(i / frames);
    }
    source.close();
    await output.finalize();
    onProgress(1);
    return new File([output.target.buffer!], `${name}.mp4`, { type: 'video/mp4' });
  };
}

function recorderEncoder(canvas: HTMLCanvasElement): Encoder | null {
  if (typeof MediaRecorder === 'undefined' || !('captureStream' in canvas)) return null;
  const type = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
  if (!type) return null;
  const mime = type.split(';')[0];
  return async (draw, duration, name, onProgress) => {
    const stream = canvas.captureStream(FPS);
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const stopped = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
    draw(0);
    rec.start(500);
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        draw(Math.min(t, duration));
        onProgress(Math.min(1, t / duration));
        if (t >= duration) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    rec.stop();
    await stopped;
    stream.getTracks().forEach((tr) => tr.stop());
    return new File(chunks, `${name}.${mime === 'video/mp4' ? 'mp4' : 'webm'}`, { type: mime });
  };
}
