import React, {
  createContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  ReactNode,
} from 'react';

interface InlineAudio {
  playAudio: () => void;
}

interface AudioQueueContextProps {
  addToQueue: (inlineAudio: InlineAudio) => void;
  playNextAudio: () => void;
  clearQueue: () => void;
  isPlaying: React.MutableRefObject<boolean>;
  claimPlayback: (stop: () => void) => void;
  releasePlayback: (stop: () => void) => void;
}

export const AudioQueueContext = createContext<AudioQueueContextProps>({
  addToQueue: () => {},
  playNextAudio: () => {},
  clearQueue: () => {},
  isPlaying: {current: false},
  claimPlayback: () => {},
  releasePlayback: () => {},
});

interface AudioQueueProps {
  children: ReactNode;
}

export const AudioQueue: React.FC<AudioQueueProps> = ({children}) => {
  const [audioQueue, setAudioQueue] = useState<InlineAudio[]>([]);
  const isPlaying = useRef<boolean>(false);
  const stopCurrent = useRef<(() => void) | null>(null);

  const playNextAudio = useCallback(() => {
    if (audioQueue.length > 0) {
      const inlineAudio = audioQueue.shift();
      isPlaying.current = true;
      inlineAudio?.playAudio();
    }
  }, [audioQueue]);

  const addToQueue = useCallback((inlineAudio: InlineAudio) => {
    setAudioQueue(prevQueue => [...prevQueue, inlineAudio]);
  }, []);

  const clearQueue = useCallback(() => {
    setAudioQueue([]);
  }, []);

  const claimPlayback = useCallback((stop: () => void) => {
    const stopPrevious = stopCurrent.current;
    stopCurrent.current = stop;
    if (stopPrevious && stopPrevious !== stop) stopPrevious();
  }, []);

  const releasePlayback = useCallback((stop: () => void) => {
    if (stopCurrent.current === stop) stopCurrent.current = null;
  }, []);

  useEffect(() => {
    if (!isPlaying.current) {
      playNextAudio();
    }
  }, [audioQueue, playNextAudio]);

  return (
    <AudioQueueContext.Provider
      value={{
        addToQueue,
        playNextAudio,
        clearQueue,
        isPlaying,
        claimPlayback,
        releasePlayback,
      }}
    >
      {children}
    </AudioQueueContext.Provider>
  );
};
