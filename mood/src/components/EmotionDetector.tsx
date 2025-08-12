import React, { useRef, useEffect, useState } from 'react';
import * as faceapi from 'face-api.js';
import { Camera, AlertCircle, Loader2, Wifi, Sun, Moon, Eye, Smile, Frown } from 'lucide-react';
import { useModelLoader } from '../hooks/useModelLoader';

interface Emotion {
  emotion: string;
  confidence: number;
}

interface FaceAnalysis {
  emotion: Emotion;
  eyeState: 'open' | 'closed' | 'winking';
  mouthState: 'neutral' | 'smiling' | 'frowning';
  eyebrowState: 'neutral' | 'raised' | 'furrowed';
}

interface CameraState {
  loading: boolean;
  error: string | null;
  stream: MediaStream | null;
}

const EmotionDetector: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [faceAnalysis, setFaceAnalysis] = useState<FaceAnalysis | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [cameraState, setCameraState] = useState<CameraState>({
    loading: true,
    error: null,
    stream: null
  });
  
  const modelState = useModelLoader();

  useEffect(() => {
    if (modelState.loaded && !cameraState.stream) {
      startVideo();
    }
  }, [modelState.loaded]);

  const startVideo = async () => {
    try {
      setCameraState(prev => ({ ...prev, loading: true, error: null }));

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: 'user'
        }
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCameraState({ loading: false, error: null, stream });
      }
    } catch (err) {
      console.error('Camera error:', err);
      setCameraState({
        loading: false,
        error: 'Camera access denied. Please allow camera permissions and refresh the page.',
        stream: null
      });
    }
  };

  const analyzeEyeState = (landmarks: faceapi.FaceLandmarks68) => {
    const leftEye = landmarks.getLeftEye();
    const rightEye = landmarks.getRightEye();
    
    // Calculate eye aspect ratio for both eyes
    const leftEAR = calculateEAR(leftEye);
    const rightEAR = calculateEAR(rightEye);
    
    const avgEAR = (leftEAR + rightEAR) / 2;
    const earDiff = Math.abs(leftEAR - rightEAR);
    
    if (avgEAR < 0.2) return 'closed';
    if (earDiff > 0.05) return 'winking';
    return 'open';
  };

  const calculateEAR = (eyePoints: faceapi.Point[]) => {
    // Eye Aspect Ratio calculation
    const p1 = eyePoints[1];
    const p2 = eyePoints[5];
    const p3 = eyePoints[2];
    const p4 = eyePoints[4];
    const p5 = eyePoints[0];
    const p6 = eyePoints[3];
    
    const vertical1 = Math.sqrt(Math.pow(p2.x - p6.x, 2) + Math.pow(p2.y - p6.y, 2));
    const vertical2 = Math.sqrt(Math.pow(p3.x - p5.x, 2) + Math.pow(p3.y - p5.y, 2));
    const horizontal = Math.sqrt(Math.pow(p1.x - p4.x, 2) + Math.pow(p1.y - p4.y, 2));
    
    return (vertical1 + vertical2) / (2 * horizontal);
  };

  const analyzeMouthState = (landmarks: faceapi.FaceLandmarks68) => {
    const mouth = landmarks.getMouth();
    
    // Calculate mouth aspect ratio
    const topLip = mouth[13];
    const bottomLip = mouth[19];
    const leftCorner = mouth[0];
    const rightCorner = mouth[6];
    
    const mouthHeight = Math.abs(topLip.y - bottomLip.y);
    const mouthWidth = Math.abs(rightCorner.x - leftCorner.x);
    const mouthRatio = mouthHeight / mouthWidth;
    
    // Analyze mouth curvature
    const leftCurve = mouth[3].y - leftCorner.y;
    const rightCurve = mouth[9].y - rightCorner.y;
    const avgCurve = (leftCurve + rightCurve) / 2;
    
    if (avgCurve < -2) return 'smiling';
    if (avgCurve > 2) return 'frowning';
    return 'neutral';
  };

  const analyzeEyebrowState = (landmarks: faceapi.FaceLandmarks68) => {
    const leftEyebrow = landmarks.getLeftEyeBrow();
    const rightEyebrow = landmarks.getRightEyeBrow();
    const leftEye = landmarks.getLeftEye();
    const rightEye = landmarks.getRightEye();
    
    // Calculate distance between eyebrows and eyes
    const leftDistance = leftEyebrow[2].y - leftEye[1].y;
    const rightDistance = rightEyebrow[2].y - rightEye[1].y;
    const avgDistance = (leftDistance + rightDistance) / 2;
    
    if (avgDistance < -15) return 'raised';
    if (avgDistance > -5) return 'furrowed';
    return 'neutral';
  };

  const detectEmotions = async () => {
    if (!videoRef.current || !canvasRef.current || !modelState.loaded || isDetecting) return;

    setIsDetecting(true);

    try {
      const detections = await faceapi
        .detectAllFaces(videoRef.current, new faceapi.TinyFaceDetectorOptions({
          inputSize: 512,
          scoreThreshold: 0.5
        }))
        .withFaceLandmarks()
        .withFaceExpressions();

      // Clear canvas
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }

      if (detections && detections.length > 0) {
        const detection = detections[0];
        const expressions = detection.expressions;
        const landmarks = detection.landmarks;

        // Find dominant emotion
        const maxExpression = Object.keys(expressions).reduce((a, b) =>
          expressions[a as keyof typeof expressions] > expressions[b as keyof typeof expressions] ? a : b
        );

        // Analyze facial features
        const eyeState = analyzeEyeState(landmarks);
        const mouthState = analyzeMouthState(landmarks);
        const eyebrowState = analyzeEyebrowState(landmarks);

        // Draw landmarks on canvas
        if (ctx && canvas) {
          canvas.width = videoRef.current.videoWidth;
          canvas.height = videoRef.current.videoHeight;
          
          // Draw face detection box
          const box = detection.detection.box;
          ctx.strokeStyle = isDarkMode ? '#60a5fa' : '#3b82f6';
          ctx.lineWidth = 2;
          ctx.strokeRect(box.x, box.y, box.width, box.height);
          
          // Draw landmarks
          ctx.fillStyle = isDarkMode ? '#fbbf24' : '#f59e0b';
          landmarks.positions.forEach(point => {
            ctx.beginPath();
            ctx.arc(point.x, point.y, 1, 0, 2 * Math.PI);
            ctx.fill();
          });
        }

        setFaceAnalysis({
          emotion: {
            emotion: maxExpression,
            confidence: expressions[maxExpression as keyof typeof expressions]
          },
          eyeState,
          mouthState,
          eyebrowState
        });
      } else {
        setFaceAnalysis(null);
      }
    } catch (error) {
      console.error('Detection error:', error);
    }

    setIsDetecting(false);
  };

  useEffect(() => {
    if (!modelState.loaded || cameraState.loading) return;

    const interval = setInterval(detectEmotions, 200);
    return () => clearInterval(interval);
  }, [modelState.loaded, cameraState.loading, isDetecting, isDarkMode]);

  const getEmotionEmoji = (emotion: string) => {
    const emojiMap: { [key: string]: string } = {
      happy: '😊',
      sad: '😢',
      angry: '😠',
      fearful: '😨',
      disgusted: '🤢',
      surprised: '😲',
      neutral: '😐'
    };
    return emojiMap[emotion] || '🤔';
  };

  const getEmotionColor = (emotion: string) => {
    const colorMap: { [key: string]: string } = {
      happy: isDarkMode ? 'text-green-400' : 'text-green-600',
      sad: isDarkMode ? 'text-blue-400' : 'text-blue-600',
      angry: isDarkMode ? 'text-red-400' : 'text-red-600',
      fearful: isDarkMode ? 'text-purple-400' : 'text-purple-600',
      disgusted: isDarkMode ? 'text-yellow-400' : 'text-yellow-600',
      surprised: isDarkMode ? 'text-orange-400' : 'text-orange-600',
      neutral: isDarkMode ? 'text-gray-400' : 'text-gray-600'
    };
    return colorMap[emotion] || (isDarkMode ? 'text-gray-400' : 'text-gray-600');
  };

  const getFeatureIcon = (feature: string, state: string) => {
    if (feature === 'eye') {
      return <Eye className={`w-5 h-5 ${state === 'closed' ? 'text-red-500' : state === 'winking' ? 'text-yellow-500' : 'text-green-500'}`} />;
    }
    if (feature === 'mouth') {
      if (state === 'smiling') return <Smile className="w-5 h-5 text-green-500" />;
      if (state === 'frowning') return <Frown className="w-5 h-5 text-red-500" />;
      return <div className="w-5 h-5 rounded-full bg-gray-400" />;
    }
    return null;
  };

  if (modelState.error || cameraState.error) {
    return (
      <div className={`min-h-screen flex items-center justify-center p-4 transition-colors duration-300 ${
        isDarkMode ? 'bg-gray-900' : 'bg-gradient-to-br from-blue-50 to-indigo-100'
      }`}>
        <div className={`rounded-2xl shadow-xl p-8 max-w-md text-center transition-colors duration-300 ${
          isDarkMode ? 'bg-gray-800 text-white' : 'bg-white text-gray-800'
        }`}>
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold mb-2">
            {modelState.error ? 'Loading Error' : 'Camera Error'}
          </h2>
          <p className={`mb-6 ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`}>
            {modelState.error || cameraState.error}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="bg-blue-500 hover:bg-blue-600 text-white px-6 py-2 rounded-lg font-medium transition-colors"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen transition-colors duration-300 ${
      isDarkMode 
        ? 'bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900' 
        : 'bg-gradient-to-br from-blue-50 via-white to-indigo-100'
    }`}>
      {/* Theme Toggle */}
      <div className="absolute top-6 right-6 z-10">
        <button
          onClick={() => setIsDarkMode(!isDarkMode)}
          className={`p-3 rounded-full shadow-lg transition-all duration-300 hover:scale-110 ${
            isDarkMode 
              ? 'bg-gray-700 text-yellow-400 hover:bg-gray-600' 
              : 'bg-white text-gray-600 hover:bg-gray-50'
          }`}
        >
          {isDarkMode ? <Sun className="w-6 h-6" /> : <Moon className="w-6 h-6" />}
        </button>
      </div>

      <div className="flex flex-col items-center justify-center min-h-screen p-4">
        <div className="w-full max-w-6xl">
          {/* Header */}
          <div className="text-center mb-8">
            <h1 className={`text-4xl md:text-6xl font-bold mb-2 transition-colors duration-300 ${
              isDarkMode ? 'text-white' : 'text-gray-800'
            }`}>
              Mood checkerrr
            </h1>
            <p className={`text-lg md:text-xl transition-colors duration-300 ${
              isDarkMode ? 'text-gray-300' : 'text-gray-600'
            }`}>
              Advanced real-time facial emotion and feature detection
            </p>
          </div>

          {/* Main Content */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Video Container */}
            <div className="lg:col-span-2">
              <div className={`rounded-3xl shadow-2xl p-6 transition-colors duration-300 ${
                isDarkMode ? 'bg-gray-800' : 'bg-white'
              }`}>
                <div className="relative aspect-video bg-gray-100 rounded-2xl overflow-hidden">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  
                  {/* Overlay Canvas for Landmarks */}
                  <canvas
                    ref={canvasRef}
                    className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                  />
                  
                  {/* Loading Overlay */}
                  {(modelState.loading || cameraState.loading) && (
                    <div className="absolute inset-0 bg-gray-900 bg-opacity-50 flex items-center justify-center">
                      <div className="text-center text-white">
                        <Loader2 className="w-12 h-12 animate-spin mx-auto mb-4" />
                        <p className="text-lg font-medium">
                          {modelState.loading ? 'Loading AI models...' : 'Starting camera...'}
                        </p>
                        {modelState.loading && (
                          <div className="flex items-center justify-center mt-2 text-sm opacity-75">
                            <Wifi className="w-4 h-4 mr-1" />
                            Downloading from CDN...
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Detection Indicator */}
                  {isDetecting && (
                    <div className="absolute top-4 right-4 bg-blue-500 text-white px-3 py-1 rounded-full text-sm flex items-center">
                      <div className="w-2 h-2 bg-white rounded-full animate-pulse mr-2" />
                      Analyzing
                    </div>
                  )}

                  {/* Camera Icon */}
                  <div className={`absolute top-4 left-4 rounded-full p-2 transition-colors duration-300 ${
                    isDarkMode ? 'bg-gray-700 bg-opacity-90' : 'bg-white bg-opacity-90'
                  }`}>
                    <Camera className={`w-5 h-5 ${isDarkMode ? 'text-gray-300' : 'text-gray-600'}`} />
                  </div>
                </div>
              </div>
            </div>

            {/* Analysis Panel */}
            <div className="space-y-6">
              {/* Emotion Display */}
              <div className={`rounded-2xl shadow-xl p-6 transition-colors duration-300 ${
                isDarkMode ? 'bg-gray-800' : 'bg-white'
              }`}>
                <h3 className={`text-xl font-semibold mb-4 transition-colors duration-300 ${
                  isDarkMode ? 'text-white' : 'text-gray-800'
                }`}>
                  Primary Emotion
                </h3>
                
                {faceAnalysis ? (
                  <div className="space-y-4">
                    <div className="text-center">
                      <span className="text-5xl animate-pulse block mb-2">
                        {getEmotionEmoji(faceAnalysis.emotion.emotion)}
                      </span>
                      <p className={`text-2xl font-bold capitalize transition-colors duration-300 ${getEmotionColor(faceAnalysis.emotion.emotion)}`}>
                        {faceAnalysis.emotion.emotion}
                      </p>
                      <p className={`text-sm transition-colors duration-300 ${
                        isDarkMode ? 'text-gray-400' : 'text-gray-500'
                      }`}>
                        {Math.round(faceAnalysis.emotion.confidence * 100)}% confidence
                      </p>
                    </div>
                    
                    {/* Confidence Bar */}
                    <div className={`w-full rounded-full h-3 transition-colors duration-300 ${
                      isDarkMode ? 'bg-gray-700' : 'bg-gray-200'
                    }`}>
                      <div
                        className="bg-gradient-to-r from-blue-500 to-indigo-500 h-3 rounded-full transition-all duration-500 ease-out"
                        style={{ width: `${faceAnalysis.emotion.confidence * 100}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <div className={`text-center py-8 transition-colors duration-300 ${
                    isDarkMode ? 'text-gray-400' : 'text-gray-400'
                  }`}>
                    <div className="text-4xl mb-2">👤</div>
                    <p>No face detected</p>
                    <p className="text-sm mt-1">Position your face in the camera view</p>
                  </div>
                )}
              </div>

              {/* Feature Analysis */}
              {faceAnalysis && (
                <div className={`rounded-2xl shadow-xl p-6 transition-colors duration-300 ${
                  isDarkMode ? 'bg-gray-800' : 'bg-white'
                }`}>
                  <h3 className={`text-xl font-semibold mb-4 transition-colors duration-300 ${
                    isDarkMode ? 'text-white' : 'text-gray-800'
                  }`}>
                    Facial Features
                  </h3>
                  
                  <div className="space-y-4">
                    {/* Eyes */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        {getFeatureIcon('eye', faceAnalysis.eyeState)}
                        <span className={`font-medium transition-colors duration-300 ${
                          isDarkMode ? 'text-gray-300' : 'text-gray-700'
                        }`}>Eyes</span>
                      </div>
                      <span className={`text-sm font-medium capitalize transition-colors duration-300 ${
                        isDarkMode ? 'text-gray-400' : 'text-gray-600'
                      }`}>
                        {faceAnalysis.eyeState}
                      </span>
                    </div>

                    {/* Mouth */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        {getFeatureIcon('mouth', faceAnalysis.mouthState)}
                        <span className={`font-medium transition-colors duration-300 ${
                          isDarkMode ? 'text-gray-300' : 'text-gray-700'
                        }`}>Mouth</span>
                      </div>
                      <span className={`text-sm font-medium capitalize transition-colors duration-300 ${
                        isDarkMode ? 'text-gray-400' : 'text-gray-600'
                      }`}>
                        {faceAnalysis.mouthState}
                      </span>
                    </div>

                    {/* Eyebrows */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <div className={`w-5 h-5 rounded ${
                          faceAnalysis.eyebrowState === 'raised' ? 'bg-yellow-500' :
                          faceAnalysis.eyebrowState === 'furrowed' ? 'bg-red-500' : 'bg-gray-400'
                        }`} />
                        <span className={`font-medium transition-colors duration-300 ${
                          isDarkMode ? 'text-gray-300' : 'text-gray-700'
                        }`}>Eyebrows</span>
                      </div>
                      <span className={`text-sm font-medium capitalize transition-colors duration-300 ${
                        isDarkMode ? 'text-gray-400' : 'text-gray-600'
                      }`}>
                        {faceAnalysis.eyebrowState}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className={`text-center mt-8 text-sm transition-colors duration-300 ${
            isDarkMode ? 'text-gray-400' : 'text-gray-500'
          }`}>
            <p>Powered by face-api.js • Advanced facial landmark detection • Works best in good lighting</p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default EmotionDetector;