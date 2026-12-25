'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Camera,
  Video,
  RefreshCw,
  RotateCcw,
  Check,
  AlertCircle,
  Square,
  Zap,
  ZapOff,
} from 'lucide-react';
import {
  CameraFilterId,
  DEFAULT_CAMERA_FILTER_ID,
  getCameraFilter,
  drawWithCameraFilter,
  bakeFilterToImageFile,
} from '../../utils/cameraFilters';
import {
  FaceLandmarkPoint,
  TemporalLandmarkSmoother,
  getVideoFaceLandmarker,
  detectFaceLandmarksImage,
} from '../../utils/faceMakeupEngine';
import { FilterSelectorBar } from './FilterSelectorBar';

export interface CameraCaptureResult {
  file: File;
  previewUrl: string;
  filterId: CameraFilterId;
  mediaType: 'image' | 'video';
}

interface CameraCaptureModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCaptureConfirm: (result: CameraCaptureResult) => Promise<void> | void;
  title?: string;
  subtitle?: string;
  confirmLabel?: string;
  allowVideo?: boolean;
  initialMode?: 'photo' | 'video';
  defaultFacingMode?: 'user' | 'environment';
  circularGuide?: boolean;
  maxVideoSeconds?: number;
  renderHeaderAction?: () => React.ReactNode;
  renderPreviewExtras?: () => React.ReactNode;
  isSubmitting?: boolean;
  submitError?: string | null;
  testId?: string;
  swipeCloseDirection?: 'both' | 'right';
  slideTransition?: 'fade' | 'right';
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  isOpen,
  onClose,
  onCaptureConfirm,
  title = 'Camera',
  subtitle = 'Real-time filters',
  confirmLabel = 'Use Photo',
  allowVideo = false,
  initialMode = 'photo',
  defaultFacingMode = 'user',
  circularGuide = false,
  maxVideoSeconds = 15,
  renderHeaderAction,
  renderPreviewExtras,
  isSubmitting = false,
  submitError = null,
  testId = 'camera-capture-modal',
  swipeCloseDirection = 'both',
  slideTransition = 'fade',
}) => {
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>(
    allowVideo ? initialMode : 'photo'
  );
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(defaultFacingMode);
  const [activeFacingMode, setActiveFacingMode] = useState<'user' | 'environment'>(defaultFacingMode);
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'denied' | 'unavailable'>('starting');
  const [cameraErrorMessage, setCameraErrorMessage] = useState<string | null>(null);

  const [selectedFilter, setSelectedFilter] = useState<CameraFilterId>(DEFAULT_CAMERA_FILTER_ID);
  const [liveThumbDataUrl, setLiveThumbDataUrl] = useState<string | null>(null);
  const [faceTrackingState, setFaceTrackingState] = useState<'idle' | 'loading' | 'tracking' | 'no_face' | 'unavailable'>('idle');
  const [capturedLandmarks, setCapturedLandmarks] = useState<FaceLandmarkPoint[] | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashOn, setFlashOn] = useState(false);

  // Raw captured media (for photos we keep the unfiltered original so users can tweak/reset filters before confirming)
  const [capturedRawUrl, setCapturedRawUrl] = useState<string | null>(null);
  const [capturedMediaType, setCapturedMediaType] = useState<'image' | 'video' | null>(null);
  const [capturedVideoFile, setCapturedVideoFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isBaking, setIsBaking] = useState(false);
  const [swipeOffsetX, setSwipeOffsetX] = useState(0);
  const [isSwipingClose, setIsSwipingClose] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const liveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const capturedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const blurScratchRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const thumbCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recordCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewRafRef = useRef<number | null>(null);
  const recordRafRef = useRef<number | null>(null);
  const smootherRef = useRef<TemporalLandmarkSmoother>(new TemporalLandmarkSmoother());
  const latestLandmarksRef = useRef<FaceLandmarkPoint[] | null>(null);
  const lastDetectMsRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);
  const selectedFilterRef = useRef<CameraFilterId>(selectedFilter);
  const activeFacingRef = useRef<'user' | 'environment'>(activeFacingMode);
  const swipeCloseStartRef = useRef<{ x: number; y: number; lockedAxis?: 'h' | 'v' } | null>(null);

  useEffect(() => {
    selectedFilterRef.current = selectedFilter;
  }, [selectedFilter]);

  useEffect(() => {
    activeFacingRef.current = activeFacingMode;
  }, [activeFacingMode]);

  useEffect(() => {
    if (isOpen) {
      setCaptureMode(allowVideo ? initialMode : 'photo');
      setFacingMode(defaultFacingMode);
      setActiveFacingMode(defaultFacingMode);
      setSelectedFilter(DEFAULT_CAMERA_FILTER_ID);
      setLocalError(null);
    }
  }, [isOpen, allowVideo, initialMode, defaultFacingMode]);

  const stopCameraStream = useCallback(() => {
    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }
    if (recordRafRef.current !== null) {
      cancelAnimationFrame(recordRafRef.current);
      recordRafRef.current = null;
    }
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    mediaRecorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {}
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setHasFlash(false);
    setFlashOn(false);
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  const detectActualFacingMode = (
    track: MediaStreamTrack | undefined,
    videoInputCount: number,
    requested: 'user' | 'environment'
  ): 'user' | 'environment' => {
    const settings = track?.getSettings?.();
    if (settings?.facingMode === 'environment') return 'environment';
    if (settings?.facingMode === 'user') return 'user';

    const label = String(track?.label || '').toLowerCase();
    if (/\b(back|rear|environment|world)\b/.test(label)) return 'environment';
    if (/\b(front|user|facetime|selfie|integrated|built-in|webcam)\b/.test(label)) return 'user';

    if (videoInputCount <= 1) return 'user';
    return requested;
  };

  const startCamera = useCallback(async () => {
    stopCameraStream();
    setCameraState('starting');
    setCameraErrorMessage(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('unavailable');
      setCameraErrorMessage(
        'Live browser camera is unavailable here. Use the device camera button below to capture a photo.'
      );
      return;
    }

    try {
      // Request wide native 4:3 sensor resolution (avoid forcing narrow portrait 1080x1920 which triggers digital crop/zoom on mobile)
      const audioConstraint = allowVideo && captureMode === 'video';
      const constraintTiers: Array<MediaStreamConstraints> = [
        {
          video: {
            facingMode: { exact: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: audioConstraint,
        },
        {
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: audioConstraint,
        },
        {
          video: { facingMode },
          audio: audioConstraint,
        },
      ];

      let stream: MediaStream | null = null;
      let lastErr: any = null;
      for (const constraints of constraintTiers) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err: any) {
          lastErr = err;
          const errName = String(err?.name || '');
          if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
            throw err;
          }
        }
      }
      if (!stream) {
        throw lastErr || new Error('Unable to acquire camera stream');
      }

      streamRef.current = stream;

      let videoInputCount = 1;
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter((d) => d.kind === 'videoinput');
        videoInputCount = videoInputs.length;
        setHasMultipleCameras(videoInputs.length > 1);
      } catch {
        setHasMultipleCameras(false);
      }

      const activeTrack = stream.getVideoTracks()[0];
      // Reset any hardware/digital zoom back to 1.0x (or device minimum) so mobile view never starts zoomed in
      try {
        const caps = activeTrack?.getCapabilities?.() as any;
        setHasFlash(Boolean(caps?.torch));
        setFlashOn(false);
        if (caps && typeof caps.zoom === 'object' && caps.zoom !== null && activeTrack?.applyConstraints) {
          const minZoom = typeof caps.zoom.min === 'number' ? caps.zoom.min : 1;
          const maxZoom = typeof caps.zoom.max === 'number' ? caps.zoom.max : minZoom;
          const targetZoom = Math.max(minZoom, Math.min(1, maxZoom));
          await activeTrack.applyConstraints({ advanced: [{ zoom: targetZoom } as any] });
        }
      } catch {
        setHasFlash(false);
        setFlashOn(false);
      }

      const detectedFacing = detectActualFacingMode(activeTrack, videoInputCount, facingMode);
      setActiveFacingMode(detectedFacing);

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('ready');
    } catch (err: any) {
      const name = String(err?.name || '');
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraState('denied');
        setCameraErrorMessage(
          'Camera permission was denied. Allow camera access in your browser or Android app settings, or use the device camera option below.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraState('unavailable');
        setCameraErrorMessage('No active camera was detected on this device.');
      } else {
        setCameraState('unavailable');
        setCameraErrorMessage('Could not start the live camera. Tap Retry Camera or open your device camera.');
      }
    }
  }, [allowVideo, captureMode, facingMode, stopCameraStream]);

  useEffect(() => {
    if (isOpen && !capturedRawUrl) {
      startCamera();
    } else if (!isOpen) {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, capturedRawUrl, startCamera, stopCameraStream]);

  // Periodically capture a tiny real frame from the live camera for authentic filter thumbnails (never fake static images)
  useEffect(() => {
    if (!isOpen || cameraState !== 'ready' || capturedRawUrl || isRecording) return;

    const sampleLiveThumb = () => {
      const video = videoRef.current;
      const thumbCanvas = thumbCanvasRef.current;
      if (!video || !thumbCanvas || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
        return;
      }
      const size = 72;
      thumbCanvas.width = size;
      thumbCanvas.height = size;
      const ctx = thumbCanvas.getContext('2d');
      if (!ctx) return;

      const minDim = Math.min(video.videoWidth, video.videoHeight);
      const sx = (video.videoWidth - minDim) / 2;
      const sy = (video.videoHeight - minDim) / 2;
      ctx.drawImage(video, sx, sy, minDim, minDim, 0, 0, size, size);
      try {
        setLiveThumbDataUrl(thumbCanvas.toDataURL('image/jpeg', 0.55));
      } catch {
        // ignore
      }
    };

    const initialTimer = setTimeout(sampleLiveThumb, 250);
    const interval = setInterval(sampleLiveThumb, 900);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [isOpen, cameraState, capturedRawUrl, isRecording]);

  // Real-time live camera canvas loop with GPU/EMA FaceLandmarker tracking & makeup rendering
  useEffect(() => {
    if (!isOpen || cameraState !== 'ready' || capturedRawUrl) return;

    let cancelled = false;
    let videoTracker: Awaited<ReturnType<typeof getVideoFaceLandmarker>> = null;
    let trackerRequested = false;
    smootherRef.current.reset();
    latestLandmarksRef.current = null;

    if (!blurScratchRef.current && typeof document !== 'undefined') {
      blurScratchRef.current = document.createElement('canvas');
    }

    const ensureTracker = () => {
      if (trackerRequested) return;
      trackerRequested = true;
      setFaceTrackingState('loading');
      getVideoFaceLandmarker()
        .then((inst) => {
          if (cancelled) return;
          videoTracker = inst;
          setFaceTrackingState(inst ? 'no_face' : 'unavailable');
        })
        .catch(() => {
          if (!cancelled) setFaceTrackingState('unavailable');
        });
    };

    const renderLoop = (now: number) => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = liveCanvasRef.current;

      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const activeDef = getCameraFilter(selectedFilterRef.current);
          const needsLandmarks = Boolean(activeDef.makeup);

          if (needsLandmarks) {
            ensureTracker();
            // Throttle MediaPipe detection (~15fps) so Moto G06 UI/touch stays snappy while canvas renders smoothly
            if (videoTracker && now - lastDetectMsRef.current >= 66) {
              lastDetectMsRef.current = now;
              try {
                const res = videoTracker.detectForVideo(video, Math.round(now));
                const smoothed = smootherRef.current.update(res?.faceLandmarks?.[0], now);
                latestLandmarksRef.current = smoothed;
                setFaceTrackingState((prev) => {
                  const next = smoothed ? 'tracking' : 'no_face';
                  return prev === next ? prev : next;
                });
              } catch {
                // Keep previous smoothed landmarks smoothly
              }
            }
          } else {
            latestLandmarksRef.current = null;
          }

          drawWithCameraFilter(ctx, video, selectedFilterRef.current, {
            dx: 0,
            dy: 0,
            dw: vw,
            dh: vh,
            mirrorX: activeFacingRef.current === 'user',
            landmarks: needsLandmarks ? latestLandmarksRef.current : null,
            blurScratchCanvas: blurScratchRef.current,
          });
        }
      }

      previewRafRef.current = requestAnimationFrame(renderLoop);
    };

    previewRafRef.current = requestAnimationFrame(renderLoop);
    return () => {
      cancelled = true;
      if (previewRafRef.current !== null) {
        cancelAnimationFrame(previewRafRef.current);
        previewRafRef.current = null;
      }
    };
  }, [isOpen, cameraState, capturedRawUrl]);

  // Render live makeup preview on the post-capture photo canvas whenever user toggles filters
  useEffect(() => {
    if (!isOpen || !capturedRawUrl || capturedMediaType !== 'image') return;

    let cancelled = false;
    if (!blurScratchRef.current && typeof document !== 'undefined') {
      blurScratchRef.current = document.createElement('canvas');
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      if (cancelled) return;
      let lm = capturedLandmarks;
      const activeDef = getCameraFilter(selectedFilter);
      if (!lm && activeDef.makeup) {
        lm = await detectFaceLandmarksImage(img).catch(() => null);
        if (!cancelled && lm) {
          setCapturedLandmarks(lm);
        }
      }
      if (cancelled) return;
      const canvas = capturedCanvasRef.current;
      if (!canvas) return;
      const w = img.naturalWidth || 1080;
      const h = img.naturalHeight || 1080;
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      drawWithCameraFilter(ctx, img, selectedFilter, {
        dx: 0,
        dy: 0,
        dw: w,
        dh: h,
        mirrorX: false,
        landmarks: lm,
        blurScratchCanvas: blurScratchRef.current,
      });
    };
    img.src = capturedRawUrl;
    return () => {
      cancelled = true;
    };
  }, [isOpen, capturedRawUrl, capturedMediaType, selectedFilter, capturedLandmarks]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (capturedRawUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(capturedRawUrl);
      }
    };
  }, [capturedRawUrl]);

  // Escape key closes camera cleanly on desktop
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isRecording && !isSubmitting && !isBaking) {
        stopCameraStream();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isRecording, isSubmitting, isBaking, stopCameraStream, onClose]);

  if (!isOpen) return null;

  const activeFilterDef = getCameraFilter(selectedFilter);

  const resetCaptureState = () => {
    if (capturedRawUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(capturedRawUrl);
    }
    setCapturedRawUrl(null);
    setCapturedMediaType(null);
    setCapturedVideoFile(null);
    setCapturedLandmarks(null);
    setLiveThumbDataUrl(null);
    setFaceTrackingState('idle');
    setLocalError(null);
  };

  const handleClose = () => {
    stopCameraStream();
    resetCaptureState();
    setSelectedFilter(DEFAULT_CAMERA_FILTER_ID);
    onClose();
  };

  const handleToggleFlash = async () => {
    const track = streamRef.current?.getVideoTracks?.()[0];
    if (!track || !hasFlash || !track.applyConstraints) return;
    const next = !flashOn;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as any] });
      setFlashOn(next);
    } catch {
      setLocalError('Flash control is unavailable for this camera lens.');
    }
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || cameraState !== 'ready') return;

    if (previewRafRef.current !== null) {
      cancelAnimationFrame(previewRafRef.current);
      previewRafRef.current = null;
    }

    const vw = video.videoWidth || 1080;
    const vh = video.videoHeight || 1920;
    const cw = video.clientWidth || liveCanvasRef.current?.clientWidth || 0;
    const ch = video.clientHeight || liveCanvasRef.current?.clientHeight || 0;

    let sx = 0;
    let sy = 0;
    let sw = vw;
    let sh = vh;

    // Match visible object-cover viewport aspect ratio so saved image matches full-screen camera preview
    if (cw > 0 && ch > 0 && vw > 0 && vh > 0) {
      const targetAspect = cw / ch;
      const sourceAspect = vw / vh;
      if (Math.abs(sourceAspect - targetAspect) > 0.01) {
        if (sourceAspect > targetAspect) {
          sw = Math.round(vh * targetAspect);
          sx = Math.max(0, Math.round((vw - sw) / 2));
        } else {
          sh = Math.round(vw / targetAspect);
          sy = Math.max(0, Math.round((vh - sh) / 2));
        }
      }
    }

    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Save raw orientation-accurate frame matching visible preview; active/tweaked filters bake on Confirm
    drawWithCameraFilter(ctx, video, 'original', {
      sx,
      sy,
      sw,
      sh,
      dx: 0,
      dy: 0,
      dw: sw,
      dh: sh,
      mirrorX: activeFacingMode === 'user',
    });

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopCameraStream();
        const url = URL.createObjectURL(blob);
        setCapturedLandmarks(null);
        setCapturedRawUrl(url);
        setCapturedMediaType('image');
        setCapturedVideoFile(null);
        setLocalError(null);
      },
      'image/jpeg',
      0.94
    );
  };

  const handleToggleVideoRecord = () => {
    if (!streamRef.current || cameraState !== 'ready') return;

    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setLocalError('Live video recording is not supported in this browser. Switch to Photo or use your device camera.');
      return;
    }

    try {
      recordedChunksRef.current = [];

      // Record through filtered canvas when supported so video preserves real-time filter & proper camera orientation
      let streamToRecord: MediaStream = streamRef.current;
      const video = videoRef.current;
      const recCanvas = recordCanvasRef.current;

      if (
        video &&
        recCanvas &&
        typeof recCanvas.captureStream === 'function' &&
        video.videoWidth > 0 &&
        video.videoHeight > 0
      ) {
        const targetW = Math.min(720, video.videoWidth);
        const scale = targetW / video.videoWidth;
        const targetH = Math.round(video.videoHeight * scale);
        recCanvas.width = targetW;
        recCanvas.height = targetH;
        const recCtx = recCanvas.getContext('2d');

        if (recCtx) {
          const drawFrame = () => {
            if (!videoRef.current) return;
            drawWithCameraFilter(recCtx, videoRef.current, selectedFilterRef.current, {
              dx: 0,
              dy: 0,
              dw: targetW,
              dh: targetH,
              mirrorX: activeFacingRef.current === 'user',
              landmarks: latestLandmarksRef.current,
              blurScratchCanvas: blurScratchRef.current,
            });
            recordRafRef.current = requestAnimationFrame(drawFrame);
          };
          drawFrame();

          const canvasStream = recCanvas.captureStream(30);
          const audioTracks = streamRef.current.getAudioTracks();
          audioTracks.forEach((t) => canvasStream.addTrack(t));
          streamToRecord = canvasStream;
        }
      }

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(streamToRecord, { mimeType })
        : new MediaRecorder(streamToRecord);

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          recordedChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = () => {
        if (recordRafRef.current !== null) {
          cancelAnimationFrame(recordRafRef.current);
          recordRafRef.current = null;
        }
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        const type = mimeType || 'video/webm';
        const blob = new Blob(recordedChunksRef.current, { type });
        if (blob.size > 0) {
          const ext = type.includes('mp4') ? 'mp4' : 'webm';
          const file = new File([blob], `capture_${Date.now()}.${ext}`, { type });
          stopCameraStream();
          setCapturedVideoFile(file);
          setCapturedMediaType('video');
          setCapturedRawUrl(URL.createObjectURL(blob));
          setLocalError(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= maxVideoSeconds) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
            return maxVideoSeconds;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setLocalError('Unable to start camera video recording. Try Photo mode or use your device camera.');
    }
  };

  const handleNativeCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > 25 * 1024 * 1024) {
      setLocalError('Captured media must be under 25 MB.');
      return;
    }
    stopCameraStream();
    const isVid = selected.type.startsWith('video/');
    setCapturedMediaType(isVid ? 'video' : 'image');
    setCapturedVideoFile(isVid ? selected : null);
    setCapturedRawUrl(URL.createObjectURL(selected));
    setLocalError(null);
    e.target.value = '';
  };

  const handleConfirm = async () => {
    if (!capturedRawUrl || !capturedMediaType) return;

    if (capturedMediaType === 'video' && capturedVideoFile) {
      await onCaptureConfirm({
        file: capturedVideoFile,
        previewUrl: capturedRawUrl,
        filterId: selectedFilter,
        mediaType: 'video',
      });
      return;
    }

    try {
      setIsBaking(true);
      setLocalError(null);
      const { file, previewUrl } = await bakeFilterToImageFile(
        capturedRawUrl,
        selectedFilter,
        `camera_${Date.now()}.jpg`,
        0.92,
        capturedLandmarks
      );
      await onCaptureConfirm({
        file,
        previewUrl,
        filterId: selectedFilter,
        mediaType: 'image',
      });
    } catch (err: any) {
      setLocalError(err?.message || 'Failed to process captured photo.');
    } finally {
      setIsBaking(false);
    }
  };

  const busy = isSubmitting || isBaking;
  const activeError = submitError || localError;

  const handleViewfinderTouchStart = (e: React.TouchEvent) => {
    if (isRecording || busy || e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-no-swipe-close="true"], input, textarea, [role="slider"]')) {
      swipeCloseStartRef.current = null;
      return;
    }
    setIsSwipingClose(false);
    swipeCloseStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
    };
  };

  const handleViewfinderTouchMove = (e: React.TouchEvent) => {
    const start = swipeCloseStartRef.current;
    if (!start || e.touches.length !== 1 || isRecording || busy) return;
    const dx = e.touches[0].clientX - start.x;
    const dy = e.touches[0].clientY - start.y;

    if (!start.lockedAxis) {
      if (Math.abs(dy) > 14 && Math.abs(dy) >= Math.abs(dx)) {
        start.lockedAxis = 'v';
        return;
      }
      if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        start.lockedAxis = 'h';
      } else {
        return;
      }
    }

    if (start.lockedAxis !== 'h') return;
    if (swipeCloseDirection === 'right' && dx <= 0) {
      setSwipeOffsetX(0);
      return;
    }
    setIsSwipingClose(true);
    setSwipeOffsetX(swipeCloseDirection === 'right' ? Math.max(0, dx) : dx);
  };

  const handleViewfinderTouchEnd = (e: React.TouchEvent) => {
    const start = swipeCloseStartRef.current;
    swipeCloseStartRef.current = null;
    setIsSwipingClose(false);
    if (!start || e.changedTouches.length !== 1 || isRecording || busy || start.lockedAxis === 'v') {
      setSwipeOffsetX(0);
      return;
    }
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    const matchesDirection = swipeCloseDirection === 'right' ? dx >= 64 : Math.abs(dx) >= 64;
    if (matchesDirection && Math.abs(dx) > Math.abs(dy) * 1.45) {
      setSwipeOffsetX(0);
      handleClose();
      return;
    }
    setSwipeOffsetX(0);
  };

  return (
    <div
      data-testid={testId}
      onTouchStart={handleViewfinderTouchStart}
      onTouchMove={handleViewfinderTouchMove}
      onTouchEnd={handleViewfinderTouchEnd}
      style={{
        transform: swipeOffsetX !== 0 ? `translate3d(${swipeOffsetX}px, 0, 0)` : undefined,
        opacity: swipeOffsetX !== 0 ? Math.max(0.45, 1 - Math.abs(swipeOffsetX) / 420) : undefined,
      }}
      className={`fixed inset-0 z-[75] bg-black overflow-hidden flex flex-col will-change-transform ${
        isSwipingClose ? '' : 'transition-[transform,opacity] duration-200 ease-out'
      } ${
        slideTransition === 'right'
          ? 'animate-in slide-in-from-right duration-200'
          : 'animate-in fade-in duration-150'
      }`}
    >
      <div className="relative w-full h-[100dvh] bg-black overflow-hidden flex flex-col">
        {/* Top Floating Camera Header */}
        <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 pt-[max(0.875rem,env(safe-area-inset-top))] pb-4 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center space-x-2">
            <div className="h-7 w-7 rounded-full bg-[#174F4B]/90 text-white flex items-center justify-center">
              <Camera className="h-3.5 w-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-white leading-tight">{title}</h2>
              <p className="text-[10px] text-white/75 flex items-center gap-1">
                <span>{subtitle}</span>
                {selectedFilter !== 'original' && selectedFilter !== 'natural' && (
                  <span className="rounded-full bg-[#174F4B]/60 border border-[#5EEAD4]/50 px-1.5 py-0.2 text-[9px] font-bold text-[#DCE7DF]">
                    {activeFilterDef.label}
                  </span>
                )}
                {!capturedRawUrl &&
                  activeFilterDef.makeup &&
                  (faceTrackingState === 'tracking' ? (
                    <span
                      data-testid="camera-face-tracked-badge"
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-1.5 py-0.2 text-[9px] font-bold text-emerald-200"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
                      <span>Face Tracked</span>
                    </span>
                  ) : faceTrackingState === 'loading' ? (
                    <span className="text-[9px] text-white/70">Initializing AR...</span>
                  ) : null)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {renderHeaderAction?.()}
            {!capturedRawUrl && cameraState === 'ready' && hasFlash && !isRecording && (
              <button
                type="button"
                data-testid="camera-flash-btn"
                onClick={handleToggleFlash}
                aria-label={flashOn ? 'Turn flash off' : 'Turn flash on'}
                title={flashOn ? 'Flash On' : 'Flash Off'}
                className={`inline-flex items-center justify-center h-8 w-8 rounded-full border text-white transition cursor-pointer ${
                  flashOn
                    ? 'bg-[#FFB547]/90 border-[#FFB547] text-black'
                    : 'bg-black/55 border-white/20 hover:bg-black/80'
                }`}
              >
                {flashOn ? <Zap className="h-3.5 w-3.5" /> : <ZapOff className="h-3.5 w-3.5" />}
              </button>
            )}
            {!capturedRawUrl && cameraState === 'ready' && !isRecording && (
              <button
                type="button"
                data-testid="switch-camera-btn"
                onClick={() => setFacingMode((prev) => (prev === 'user' ? 'environment' : 'user'))}
                aria-label={activeFacingMode === 'user' ? 'Switch to Back Camera' : 'Switch to Front Camera'}
                title={
                  hasMultipleCameras
                    ? activeFacingMode === 'user'
                      ? 'Switch to Back Camera'
                      : 'Switch to Front Camera'
                    : 'Camera Lens'
                }
                className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full bg-black/55 border border-white/20 text-white hover:bg-black/80 text-[11px] font-bold transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{activeFacingMode === 'user' ? 'Front' : 'Back'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close camera"
              data-testid="camera-close-btn"
              className="h-8 w-8 rounded-full bg-black/55 border border-white/20 text-white hover:bg-black/80 flex items-center justify-center transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Hidden canvases & native camera fallback */}
        <canvas ref={canvasRef} className="hidden" />
        <canvas ref={thumbCanvasRef} className="hidden" />
        <canvas ref={recordCanvasRef} className="hidden" />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept={allowVideo && captureMode === 'video' ? 'video/*' : 'image/*'}
          capture={facingMode}
          onChange={handleNativeCameraCapture}
          className="hidden"
        />

        {/* MAIN FULL-SCREEN VIEWFINDER OR CAPTURED PREVIEW */}
        <div
          data-testid="camera-viewfinder"
          className={`relative bg-black flex items-center justify-center overflow-hidden ${
            capturedRawUrl ? 'flex-1 w-full' : 'absolute inset-0 w-full h-full'
          }`}
        >
          {capturedRawUrl && capturedMediaType ? (
            capturedMediaType === 'video' ? (
              <video
                src={capturedRawUrl}
                autoPlay
                loop
                playsInline
                controls
                className="w-full h-full object-contain"
              />
            ) : (
              <div className="relative w-full h-full flex items-center justify-center bg-black">
                <canvas
                  ref={capturedCanvasRef}
                  data-testid="camera-captured-preview-canvas"
                  aria-label="Captured photo preview with active filter"
                  className="w-full h-full object-contain"
                />
              </div>
            )
          ) : (
            <>
            <div
              data-testid="camera-live-stage"
              className="relative w-full h-full flex items-center justify-center overflow-hidden"
            >
              {/* Invisible full-size video stream keeps hardware camera frames actively decoding in Android WebView */}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-[0.001]"
              />
              <canvas
                ref={liveCanvasRef}
                data-testid="camera-live-canvas"
                className={`relative z-[1] w-full h-full object-cover transition-opacity duration-200 ${
                  cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </div>

              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white z-20">
                  <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#174F4B] border-t-transparent" />
                  <p className="text-xs font-semibold text-[#8A8D93]">Opening camera...</p>
                </div>
              )}

              {(cameraState === 'denied' || cameraState === 'unavailable') && (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center bg-[#0B0B0C]">
                  <div className="h-14 w-14 rounded-full bg-[#141416] border border-[#174F4B]/40 text-[#174F4B] flex items-center justify-center mb-3">
                    <AlertCircle className="h-7 w-7" />
                  </div>
                  <h3 className="text-sm font-extrabold text-white">
                    {cameraState === 'denied' ? 'Camera Permission Required' : 'Live Camera Unavailable'}
                  </h3>
                  <p className="text-xs text-[#8A8D93] mt-1.5 max-w-xs leading-relaxed">
                    {cameraErrorMessage}
                  </p>
                  <div className="mt-5 flex flex-col sm:flex-row items-center gap-2.5 w-full max-w-xs">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="w-full px-4 py-2.5 rounded-xl bg-[#141416] border border-[#2C2D31] hover:border-[#174F4B] text-xs font-bold text-white transition cursor-pointer"
                    >
                      Retry Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-bold text-white transition cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Open Device Camera</span>
                    </button>
                  </div>
                </div>
              )}

              {isRecording && (
                <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-black/75 border border-[#174F4B] px-3 py-1 text-xs font-bold text-white">
                  <span className="h-2 w-2 rounded-full bg-[#174F4B] animate-pulse" />
                  <span>00:{String(recordSeconds).padStart(2, '0')} / 00:{maxVideoSeconds}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* BOTTOM CONTROLS: FILTERS + SHUTTER OR PREVIEW CONFIRMATION */}
        {capturedRawUrl ? (
          <div className="bg-[#141416] border-t border-[#2C2D31] p-4 space-y-3 shrink-0">
            {activeError && (
              <div className="rounded-xl border border-[#174F4B]/40 bg-[#174F4B]/10 px-3 py-2 text-xs text-[#DCE7DF]">
                {activeError}
              </div>
            )}

            {/* Post-capture Filter Strip (for Photos) using the ACTUAL captured photo as preview */}
            {capturedMediaType === 'image' && (
              <div data-no-swipe-close="true">
                <FilterSelectorBar
                  selectedFilter={selectedFilter}
                  onSelectFilter={setSelectedFilter}
                  previewSrc={capturedRawUrl}
                  compact
                  disabled={busy}
                />
              </div>
            )}

            {renderPreviewExtras?.()}

            <div className="flex items-center justify-between gap-2.5 pt-1">
              <button
                type="button"
                onClick={resetCaptureState}
                disabled={busy}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#174F4B] text-xs font-bold text-[#8A8D93] hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retake</span>
              </button>

              <button
                type="button"
                data-testid="camera-confirm-btn"
                onClick={handleConfirm}
                disabled={busy}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#174F4B] hover:bg-[#1F635D] text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
              >
                {busy ? (
                  <>
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Processing...</span>
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    <span>{confirmLabel}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        ) : (
          <div className="absolute bottom-0 inset-x-0 z-30 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-4 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex flex-col items-center gap-3">
            {activeError && (
              <div className="w-full rounded-xl border border-[#174F4B]/40 bg-[#174F4B]/10 px-3 py-2 text-xs text-[#DCE7DF] text-center">
                {activeError}
              </div>
            )}

            {/* Real-Time Camera Filter Selector with live sampled camera frame previews */}
            {cameraState === 'ready' && (
              <div data-no-swipe-close="true" className="w-full flex justify-center">
                <FilterSelectorBar
                  selectedFilter={selectedFilter}
                  onSelectFilter={setSelectedFilter}
                  previewSrc={liveThumbDataUrl}
                  mirrorPreview={activeFacingMode === 'user'}
                  compact
                  disabled={isRecording}
                />
              </div>
            )}

            {/* Mode Selector (only when video is enabled) */}
            {allowVideo && (
              <div className="inline-flex items-center rounded-full bg-[#141416] border border-[#2C2D31] p-1">
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setCaptureMode('photo')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                    captureMode === 'photo'
                      ? 'bg-[#174F4B] text-white'
                      : 'text-[#8A8D93] hover:text-white'
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Photo</span>
                </button>
                <button
                  type="button"
                  disabled={isRecording}
                  onClick={() => setCaptureMode('video')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                    captureMode === 'video'
                      ? 'bg-[#174F4B] text-white'
                      : 'text-[#8A8D93] hover:text-white'
                  }`}
                >
                  <Video className="h-3.5 w-3.5" />
                  <span>Video</span>
                </button>
              </div>
            )}

            {/* Instant Camera Shutter Button */}
            <button
              type="button"
              data-testid="camera-shutter-btn"
              disabled={cameraState !== 'ready'}
              onClick={captureMode === 'photo' ? handleSnapPhoto : handleToggleVideoRecord}
              aria-label={
                captureMode === 'photo'
                  ? 'Take photo'
                  : isRecording
                  ? 'Stop video recording'
                  : 'Start video recording'
              }
              className="h-[68px] w-[68px] rounded-full border-4 border-white/90 p-1.5 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              {isRecording ? (
                <div className="h-7 w-7 rounded-md bg-[#174F4B] flex items-center justify-center">
                  <Square className="h-3.5 w-3.5 text-white fill-white" />
                </div>
              ) : (
                <div
                  className={`h-full w-full rounded-full transition-colors ${
                    captureMode === 'video' ? 'bg-[#174F4B]' : 'bg-white'
                  }`}
                />
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
