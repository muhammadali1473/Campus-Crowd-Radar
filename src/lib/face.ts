'use client'

// Loads the face models once and wraps detection. Everything runs in the browser; no image leaves the device.
export type FaceApi = typeof import('@vladmandic/face-api')

let loading: Promise<FaceApi> | null = null

export function loadFaceApi(): Promise<FaceApi> {
  loading ??= (async () => {
    const f = await import('@vladmandic/face-api')
    await (f.tf as unknown as { ready: () => Promise<void> }).ready()
    await Promise.all([
      f.nets.tinyFaceDetector.loadFromUri('/models'),
      f.nets.faceLandmark68Net.loadFromUri('/models'),
      f.nets.faceRecognitionNet.loadFromUri('/models'),
    ])
    return f
  })()
  return loading
}

export async function openCamera(video: HTMLVideoElement): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false })
  video.srcObject = stream
  await video.play()
  return stream
}

export function detectFaces(f: FaceApi, video: HTMLVideoElement) {
  return f
    .detectAllFaces(video, new f.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 }))
    .withFaceLandmarks()
    .withFaceDescriptors()
}
