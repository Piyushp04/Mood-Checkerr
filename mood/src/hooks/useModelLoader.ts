import { useEffect, useState } from 'react';
import * as faceapi from 'face-api.js';

interface ModelState {
  loaded: boolean;
  loading: boolean;
  error: string | null;
}

export const useModelLoader = () => {
  const [modelState, setModelState] = useState<ModelState>({
    loaded: false,
    loading: false,
    error: null
  });

  useEffect(() => {
    const loadModels = async () => {
      setModelState({ loaded: false, loading: true, error: null });
      
      try {
        // Check if models are already loaded
        if (faceapi.nets.tinyFaceDetector.isLoaded && 
            faceapi.nets.faceExpressionNet.isLoaded) {
          setModelState({ loaded: true, loading: false, error: null });
          return;
        }

        const MODEL_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights';
        
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
          faceapi.nets.faceExpressionNet.loadFromUri(MODEL_URL),
        ]);

        setModelState({ loaded: true, loading: false, error: null });
      } catch (error) {
        console.error('Failed to load models:', error);
        setModelState({ 
          loaded: false, 
          loading: false, 
          error: 'Failed to load AI models. Please check your internet connection.' 
        });
      }
    };

    loadModels();
  }, []);

  return modelState;
};