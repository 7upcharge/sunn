// Camera plus on-device hand tracking (MediaPipe). Frames are never uploaded.
const VERSION = "1.5.0";
const CDN = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}`;
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

let trackerPromise = null;

export function loadTracker() {
  trackerPromise ??= createTracker().catch((error) => {
    trackerPromise = null; // let the rider retry after a network failure
    throw error;
  });
  return trackerPromise;
}

async function createTracker() {
  const { FilesetResolver, HandLandmarker } = await import(`${CDN}/vision_bundle.mjs`);
  const fileset = await FilesetResolver.forVisionTasks(`${CDN}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: "VIDEO", numHands: 1,
  });
  try {
    return await HandLandmarker.createFromOptions(fileset, options("GPU"));
  } catch (error) {
    console.warn("GPU hand tracking unavailable, using CPU", error);
    return HandLandmarker.createFromOptions(fileset, options("CPU"));
  }
}

export class CameraUnsupportedError extends Error {}

export async function openCamera(video) {
  // Browsers hide the camera on pages that are not https or localhost.
  if (!navigator.mediaDevices?.getUserMedia) throw new CameraUnsupportedError("no camera access");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
  });
  const stop = () => stream.getTracks().forEach((track) => track.stop());
  try {
    video.srcObject = stream;
    await video.play();
  } catch (error) {
    stop();
    throw error;
  }
  return stop;
}

/** Calls onFrame({t, world, image}) once per new video frame. Returns a stop function. */
export function trackHand(tracker, video, onFrame) {
  let running = true;
  let lastVideoTime = -1;
  const step = () => {
    if (!running) return;
    if (video.currentTime !== lastVideoTime) {
      lastVideoTime = video.currentTime;
      const t = performance.now();
      const found = tracker.detectForVideo(video, t);
      onFrame({ t, world: found.worldLandmarks[0] ?? null, image: found.landmarks[0] ?? null });
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  return () => { running = false; };
}

/** Stand-in hand for trying the screens without a camera. Always labelled on screen. */
export function simulateHand(getHz, onFrame) {
  const timer = setInterval(() => {
    const t = performance.now();
    const reach = 1.45 + 0.45 * Math.cos((2 * Math.PI * getHz() * t) / 1000);
    const world = Array.from({ length: 21 }, () => ({ x: 0, y: 0, z: 0 }));
    world[9].y = 0.09;
    for (const tip of [8, 12, 16, 20]) world[tip].y = 0.09 * reach;
    onFrame({ t, world, image: null });
  }, 33);
  return () => clearInterval(timer);
}
