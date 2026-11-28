/** Render deterministic narrated video frames with local HTML and FFmpeg.
 * Run from the repository root after synthesize.py. No credentials or online services.
 */
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile, writeFile, mkdir, stat, rename } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
const root = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(root, '../package.json'));
const { chromium } = require('@playwright/test');
const cache = join(root, '.cache');
const publicDir = resolve(root, '../public/video');
const inputFps = Number(process.env.BLOT_VIDEO_FPS || 4);
const timeline = JSON.parse(await readFile(join(cache, 'timeline.json'), 'utf8'));
const source = await Promise.all(['player.html', 'video.css', 'video.js'].map(name => readFile(join(root, name))));
const fingerprint = createHash('sha256').update(JSON.stringify(timeline)).update(String(inputFps));
source.forEach(content => fingerprint.update(content));
const framesDir = join(cache, `frames-${fingerprint.digest('hex').slice(0, 12)}`);
await mkdir(framesDir, { recursive: true });
await mkdir(publicDir, { recursive: true });
const totalFrames = Math.ceil(timeline.duration * inputFps) + 1;
const output = join(cache, 'rendered-blot-guide.mp4');
const published = join(publicDir, 'blot-guide.mp4');
const errors = [];
const ffmpeg = spawn('ffmpeg', ['-hide_banner', '-y', '-loglevel', 'warning', '-thread_queue_size', '128', '-f', 'image2pipe', '-framerate', String(inputFps), '-vcodec', 'mjpeg', '-i', 'pipe:0', '-i', join(cache, 'narration.wav'), '-f', 'ffmetadata', '-i', join(cache, 'chapters.ffmetadata'), '-map', '0:v:0', '-map', '1:a:0', '-map_metadata', '2', '-map_chapters', '2', '-vf', 'framerate=fps=24:interp_start=0:interp_end=255:scene=100,format=yuv420p', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=9', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-threads', '4', '-c:a', 'aac', '-b:a', '96k', '-ar', '48000', '-movflags', '+faststart', '-shortest', output], { stdio: ['pipe', 'ignore', 'pipe'] });
ffmpeg.stderr.on('data', chunk => { const message = chunk.toString(); errors.push(message); if (errors.length > 100) errors.shift(); });
ffmpeg.stdin.on('error', error => errors.push(error.message));
const completion = new Promise(resolveCompletion => ffmpeg.on('close', (code, signal) => resolveCompletion({ code, signal })));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disk-cache-size=1048576', '--media-cache-size=1048576', '--hide-scrollbars'] });
let previousScene = -1;
const began = Date.now();
function wrapCaption(text) {
  if (text.length < 73) return text;
  const spaces = [...text.matchAll(/\s/g)].map(match => match.index);
  const middle = spaces.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0];
  return middle ? `${text.slice(0, middle)}\n${text.slice(middle + 1)}` : text;
}
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page.on('pageerror', error => { throw new Error(`Video visual renderer: ${error.message}`); });
  await page.goto(process.env.BLOT_VIDEO_RENDER_URL || 'http://127.0.0.1:5190/video/player.html');
  await page.evaluate(() => window.videoReady);
  const dimensions = await page.locator('#canvas').boundingBox();
  if (!dimensions || dimensions.width !== 1920 || dimensions.height !== 1080) throw new Error(`Expected 1920×1080 canvas; got ${JSON.stringify(dimensions)}`);
  // A clean title frame also becomes the fast-loading native video poster.
  await page.evaluate(scene => window.renderVideoFrame({ scene, index: 0, progress: 0.7, caption: 'Հայերեն պատմում, պարզ օրինակներ և մտածելու քարտեզներ։' }), timeline.scenes[0]);
  await page.screenshot({ path: join(publicDir, 'blot-guide-poster.jpg'), type: 'jpeg', quality: 90 });
  for (let frame = 0; frame < totalFrames; frame++) {
    const at = Math.min(frame / inputFps, timeline.duration - 0.001);
    const index = timeline.scenes.findIndex(scene => at >= scene.start && at < scene.end);
    const sceneIndex = index < 0 ? timeline.scenes.length - 1 : index;
    const scene = timeline.scenes[sceneIndex];
    const progress = Math.max(0, Math.min(1, (at - scene.start) / scene.duration));
    const spoken = scene.captions.filter(caption => caption.start <= at).at(-1);
    const caption = spoken ? wrapCaption(spoken.text) : '';
    const file = join(framesDir, `${String(frame).padStart(6, '0')}.jpg`);
    let image;
    try { image = await readFile(file); }
    catch {
      await page.evaluate(payload => window.renderVideoFrame(payload), { scene, index: sceneIndex, progress, caption });
      image = await page.screenshot({ type: 'jpeg', quality: 86, animations: 'disabled' });
      await writeFile(file, image);
    }
    if (!ffmpeg.stdin.write(image)) await once(ffmpeg.stdin, 'drain');
    if (sceneIndex !== previousScene || frame % 160 === 0) {
      console.log(JSON.stringify({ frame, totalFrames, percent: Math.round(frame / totalFrames * 100), scene: scene.id, elapsed: Math.round((Date.now() - began) / 1000) }));
      previousScene = sceneIndex;
    }
  }
  ffmpeg.stdin.end();
  const result = await completion;
  if (result.code !== 0) throw new Error(`FFmpeg failed (${result.code}/${result.signal}): ${errors.join('')}`);
  const info = await stat(output);
  if (info.size > 95 * 1024 * 1024) throw new Error(`Video exceeds safe GitHub file size: ${(info.size / 1024 / 1024).toFixed(1)} MiB. Re-encode at a higher CRF before committing.`);
  await rename(output, published);
  console.log(JSON.stringify({ status: 'complete', output: published, megabytes: (info.size / 1024 / 1024).toFixed(2), seconds: timeline.duration, frames: totalFrames, elapsed: Math.round((Date.now() - began) / 1000) }));
} catch (error) {
  ffmpeg.stdin.destroy(); ffmpeg.kill('SIGTERM'); throw error;
} finally { await browser.close(); }
