"use client";

import { Component, memo, ReactNode, Suspense, useCallback, useEffect } from 'react';
import { Bounds, OrbitControls, useAnimations, useGLTF } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';

interface ModelViewerProps {
  glbUrl: string;
  onReady?: () => void;
  onError?: () => void;
  onControlEnd?: () => void;
}

interface ModelSceneProps {
  modelUrl: string;
  onReady?: () => void;
}

interface ViewerErrorBoundaryProps {
  children: ReactNode;
  onError?: () => void;
  resetKey: string;
}

interface ViewerErrorBoundaryState {
  hasError: boolean;
}

class ViewerErrorBoundary extends Component<ViewerErrorBoundaryProps, ViewerErrorBoundaryState> {
  state: ViewerErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError(): ViewerErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError?.();
  }

  componentDidUpdate(prevProps: ViewerErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) return null;

    return this.props.children;
  }
}

const ModelScene = ({ modelUrl, onReady }: ModelSceneProps) => {
  const gltf = useGLTF(modelUrl, true);
  const { actions, names } = useAnimations(gltf.animations, gltf.scene);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      onReady?.();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [modelUrl, onReady]);

  useEffect(() => {
    if (!names.length) return;

    names.forEach((name) => {
      actions?.[name]?.reset().fadeIn(0.2).play();
    });

    return () => {
      names.forEach((name) => {
        actions?.[name]?.fadeOut(0.2).stop();
      });
    };
  }, [actions, names]);

  return (
    // eslint-disable-next-line jsx-react/no-unknown-property
    <primitive object={gltf.scene} dispose={null} />
  );
};

const CanvasFallback = () => null;

const ModelViewer = ({ glbUrl, onReady, onError, onControlEnd }: ModelViewerProps) => {
  const handleControlEnd = useCallback(() => {
    onControlEnd?.();
  }, [onControlEnd]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        style={{ width: '100%', height: '100%' }}
        gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true }}
        camera={{ position: [0, 0, 3.2], fov: 34 }}
      >
        <ViewerErrorBoundary resetKey={glbUrl} onError={onError}>
          <Suspense fallback={<CanvasFallback />}>
            {/* eslint-disable-next-line jsx-react/no-unknown-property */}
            <ambientLight intensity={0.7} />
            {/* eslint-disable-next-line jsx-react/no-unknown-property */}
            <hemisphereLight intensity={0.5} groundColor="#d9dde4" />
            {/* eslint-disable-next-line jsx-react/no-unknown-property */}
            <directionalLight position={[1, 1, 1]} intensity={1.5} />
            {/* eslint-disable-next-line jsx-react/no-unknown-property */}
            <directionalLight position={[-1, 0.5, -1]} intensity={0.8} />
            <Bounds fit clip margin={1.05}>
              <ModelScene modelUrl={glbUrl} onReady={onReady} />
            </Bounds>
          </Suspense>
        </ViewerErrorBoundary>
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.05}
          minDistance={0.5}
          maxDistance={10}
          onEnd={handleControlEnd}
        />
      </Canvas>
    </div>
  );
};

export default memo(ModelViewer);
