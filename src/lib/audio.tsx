import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

type Ctx = {
  /** Which preview is playing (any stable key, e.g. a post id), or null. */
  current: string | null;
  play: (key: string, url: string) => void;
  toggle: (key: string, url: string) => void;
  stop: () => void;
};

const AudioCtx = createContext<Ctx | null>(null);

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const player = useRef<AudioPlayer | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const currentRef = useRef<string | null>(null);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => {});
    const p = createAudioPlayer(null);
    player.current = p;
    const sub = p.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) {
        currentRef.current = null;
        setCurrent(null);
      }
    });
    return () => {
      sub.remove();
      p.remove();
    };
  }, []);

  const stop = useCallback(() => {
    player.current?.pause();
    currentRef.current = null;
    setCurrent(null);
  }, []);

  const play = useCallback((key: string, url: string) => {
    const p = player.current;
    if (!p) return;
    if (currentRef.current !== key) p.replace({ uri: url });
    else p.seekTo(0);
    p.play();
    currentRef.current = key;
    setCurrent(key);
  }, []);

  const toggle = useCallback(
    (key: string, url: string) => (currentRef.current === key ? stop() : play(key, url)),
    [play, stop],
  );

  const value = useMemo(() => ({ current, play, toggle, stop }), [current, play, toggle, stop]);
  return <AudioCtx.Provider value={value}>{children}</AudioCtx.Provider>;
}

export function useAudio(): Ctx {
  const ctx = useContext(AudioCtx);
  if (!ctx) throw new Error('useAudio outside AudioProvider');
  return ctx;
}
