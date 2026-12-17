'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  X,
  Camera,
  Video,
  RefreshCw,
  RotateCcw,
  Send,
  Lock,
  AlertCircle,
  Square,
} from 'lucide-react';
import { storyService } from '../../services/storyService';

interface CaptureMomentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onMomentCreated: () => void;
}

const MAX_VIDEO_SECONDS = 15;

export const CaptureMomentModal: React.FC<CaptureMomentModalProps> = ({
  isOpen,
  onClose,
  onMomentCreated,
}) => {
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>('photo');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [activeFacingMode, setActiveFacingMode] = useState<'user' | 'environment'>('user');
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'denied' | 'unavailable'>('starting');
  const [cameraErrorMessage, setCameraErrorMessage] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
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

    // Single-camera laptops/desktops (e.g. MacBook webcam) face the user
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
        'Live browser camera is unavailable here. Use the instant device camera button below to capture your Moment.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        // Request the exact requested lens first so phones reliably switch between front & back cameras
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { exact: facingMode },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: captureMode === 'video',
        });
      } catch (exactErr: any) {
        const errName = String(exactErr?.name || '');
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          throw exactErr;
        }
        // Fallback for devices without that exact lens (e.g., laptops with only a front webcam)
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: captureMode === 'video',
        });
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
          'Camera permission was denied. Allow camera access in your browser or device settings to capture a Moment.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setCameraState('unavailable');
        setCameraErrorMessage('No active camera was detected on this device.');
      } else {
        setCameraState('unavailable');
        setCameraErrorMessage('Could not start the live camera. Tap Retry Camera or open your device camera.');
      }
    }
  }, [captureMode, facingMode, stopCameraStream]);

  useEffect(() => {
    if (isOpen && !capturedFile) {
      startCamera();
    } else if (!isOpen) {
      stopCameraStream();
    }
    return () => {
      stopCameraStream();
    };
  }, [isOpen, capturedFile, startCamera, stopCameraStream]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  if (!isOpen) return null;

  const handleClose = () => {
    stopCameraStream();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCapturedFile(null);
    setPreviewUrl(null);
    setCaption('');
    setSubmitError(null);
    onClose();
  };

  const handleSnapPhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || cameraState !== 'ready') return;

    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 1920;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Front camera mirrors like a natural mirror (left face on left, right face on right);
    // Back camera stays completely un-mirrored (true world view). Captured photo matches preview 1:1.
    if (activeFacingMode === 'user') {
      ctx.setTransform(-1, 0, 0, 1, width, 0);
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `moment_${Date.now()}.jpg`, { type: 'image/jpeg' });
        stopCameraStream();
        setCapturedFile(file);
        setPreviewUrl(URL.createObjectURL(blob));
        setSubmitError(null);
      },
      'image/jpeg',
      0.92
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
      setSubmitError('Live video recording is not supported in this browser. Switch to Photo or use your device camera.');
      return;
    }

    try {
      recordedChunksRef.current = [];
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : '';

      const recorder = mimeType
        ? new MediaRecorder(streamRef.current, { mimeType })
        : new MediaRecorder(streamRef.current);

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          recordedChunksRef.current.push(evt.data);
        }
      };

      recorder.onstop = () => {
        if (recordTimerRef.current) {
          clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);
        const type = mimeType || 'video/webm';
        const blob = new Blob(recordedChunksRef.current, { type });
        if (blob.size > 0) {
          const ext = type.includes('mp4') ? 'mp4' : 'webm';
          const file = new File([blob], `moment_${Date.now()}.${ext}`, { type });
          stopCameraStream();
          setCapturedFile(file);
          setPreviewUrl(URL.createObjectURL(blob));
          setSubmitError(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= MAX_VIDEO_SECONDS) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
              mediaRecorderRef.current.stop();
            }
            return MAX_VIDEO_SECONDS;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      setSubmitError('Unable to start camera video recording. Try Photo mode or use your device camera.');
    }
  };

  const handleNativeCameraCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (selected.size > 25 * 1024 * 1024) {
      setSubmitError('Captured Moment must be under 25 MB.');
      return;
    }
    stopCameraStream();
    setCapturedFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
    setSubmitError(null);
  };

  const handleRetake = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setCapturedFile(null);
    setPreviewUrl(null);
    setSubmitError(null);
  };

  const handleShareMoment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!capturedFile) return;

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      const formData = new FormData();
      formData.append('media', capturedFile);
      formData.append('caption', caption.trim());
      formData.append('privacy', 'friends');

      await storyService.createStory(formData);
      window.dispatchEvent(new Event('goreflexa_moment_created'));
      onMomentCreated();
      handleClose();
    } catch (err: any) {
      setSubmitError(err?.response?.data?.message || err?.message || 'Failed to share Moment.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isCapturedVideo = capturedFile?.type.startsWith('video/');

  return (
    <div
      data-testid="capture-moment-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 backdrop-blur-md p-0 sm:p-4"
    >
      <div className="relative w-full h-full sm:h-[88vh] sm:max-h-[780px] sm:max-w-md bg-[#0B0B0C] sm:rounded-3xl border-0 sm:border border-[#2C2D31] overflow-hidden flex flex-col shadow-2xl">
        {/* Top Camera Header */}
        <div className="absolute top-0 inset-x-0 z-30 flex items-center justify-between px-4 py-3.5 bg-gradient-to-b from-black/80 via-black/40 to-transparent">
          <div className="flex items-center space-x-2">
            <div className="h-7 w-7 rounded-full bg-[#A63D46]/90 text-white flex items-center justify-center">
              <Camera className="h-3.5 w-3.5" />
            </div>
            <div>
              <h2 className="text-xs font-extrabold text-white leading-tight">Capture the moment</h2>
              <p className="text-[10px] text-white/75 flex items-center gap-1">
                <Lock className="h-2.5 w-2.5 text-[#E5A3A9]" />
                <span>Friends only · 24h</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!capturedFile && cameraState === 'ready' && !isRecording && (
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
                    : 'Front Camera active'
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
              className="h-8 w-8 rounded-full bg-black/50 border border-white/20 text-white hover:bg-black/75 flex items-center justify-center transition cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Hidden canvas for instant photo snapshot + native camera fallback input */}
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={nativeCameraInputRef}
          type="file"
          accept={captureMode === 'video' ? 'video/*' : 'image/*'}
          capture={facingMode}
          onChange={handleNativeCameraCapture}
          className="hidden"
        />

        {/* MAIN VIEWFINDER OR CAPTURED PREVIEW */}
        <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
          {capturedFile && previewUrl ? (
            isCapturedVideo ? (
              <video
                src={previewUrl}
                autoPlay
                loop
                playsInline
                controls
                className="w-full h-full object-contain"
              />
            ) : (
              <img
                src={previewUrl}
                alt="Captured Moment preview"
                className="w-full h-full object-contain"
              />
            )
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ transform: activeFacingMode === 'user' ? 'scaleX(-1)' : 'none' }}
                className={`w-full h-full object-cover ${
                  cameraState === 'ready' ? 'opacity-100' : 'opacity-0'
                } transition-opacity duration-200`}
              />

              {cameraState === 'starting' && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
                  <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#A63D46] border-t-transparent" />
                  <p className="text-xs font-semibold text-[#8A8D93]">Opening camera...</p>
                </div>
              )}

              {(cameraState === 'denied' || cameraState === 'unavailable') && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center bg-[#0B0B0C]">
                  <div className="h-14 w-14 rounded-full bg-[#141416] border border-[#A63D46]/40 text-[#A63D46] flex items-center justify-center mb-3">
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
                      className="w-full px-4 py-2.5 rounded-xl bg-[#141416] border border-[#2C2D31] hover:border-[#A63D46] text-xs font-bold text-white transition cursor-pointer"
                    >
                      Retry Camera
                    </button>
                    <button
                      type="button"
                      onClick={() => nativeCameraInputRef.current?.click()}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-xs font-bold text-white transition cursor-pointer"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Open Device Camera</span>
                    </button>
                  </div>
                </div>
              )}

              {isRecording && (
                <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 rounded-full bg-black/70 border border-[#A63D46] px-3 py-1 text-xs font-bold text-white">
                  <span className="h-2 w-2 rounded-full bg-[#A63D46] animate-pulse" />
                  <span>00:{String(recordSeconds).padStart(2, '0')} / 00:{MAX_VIDEO_SECONDS}</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* BOTTOM CONTROLS: SHUTTER (LIVE CAMERA) OR SHARE BAR (PREVIEW) */}
        {capturedFile ? (
          <form
            onSubmit={handleShareMoment}
            className="bg-[#141416] border-t border-[#2C2D31] p-4 space-y-3"
          >
            {submitError && (
              <div className="rounded-xl border border-[#A63D46]/40 bg-[#A63D46]/10 px-3 py-2 text-xs text-[#E5A3A9]">
                {submitError}
              </div>
            )}

            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption to your Moment..."
              maxLength={200}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] text-xs text-white placeholder-[#6F737A] focus:outline-none focus:border-[#A63D46]"
            />

            <div className="flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={handleRetake}
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#2C2D31] bg-[#0B0B0C] hover:border-[#A63D46] text-xs font-bold text-[#8A8D93] hover:text-white transition cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Retake</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#A63D46] hover:bg-[#B64B54] text-xs font-extrabold text-white transition cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    <span>Sharing Moment...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    <span>Share Moment</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <div className="bg-[#0B0B0C]/95 border-t border-[#2C2D31] px-4 py-5 flex flex-col items-center gap-4">
            {submitError && (
              <div className="w-full rounded-xl border border-[#A63D46]/40 bg-[#A63D46]/10 px-3 py-2 text-xs text-[#E5A3A9] text-center">
                {submitError}
              </div>
            )}

            {/* Mode Selector: Photo | Video */}
            <div className="inline-flex items-center rounded-full bg-[#141416] border border-[#2C2D31] p-1">
              <button
                type="button"
                disabled={isRecording}
                onClick={() => setCaptureMode('photo')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold transition cursor-pointer ${
                  captureMode === 'photo'
                    ? 'bg-[#A63D46] text-white'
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
                    ? 'bg-[#A63D46] text-white'
                    : 'text-[#8A8D93] hover:text-white'
                }`}
              >
                <Video className="h-3.5 w-3.5" />
                <span>Video</span>
              </button>
            </div>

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
              className="h-[72px] w-[72px] rounded-full border-4 border-white/90 p-1.5 flex items-center justify-center transition-transform active:scale-95 disabled:opacity-40 cursor-pointer"
            >
              {isRecording ? (
                <div className="h-7 w-7 rounded-md bg-[#A63D46] flex items-center justify-center">
                  <Square className="h-3.5 w-3.5 text-white fill-white" />
                </div>
              ) : (
                <div
                  className={`h-full w-full rounded-full transition-colors ${
                    captureMode === 'video' ? 'bg-[#A63D46]' : 'bg-white'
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
