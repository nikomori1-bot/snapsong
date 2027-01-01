import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';

type Ctx = {
  /** Which preview is playing (any stable key, e.g. a post id), or null. */
  current: string | null;
  play: (key: string, url: string) => void;
  toggle: (key: string, url: string) => void;
  stop: () => void;
};

const AudioCtx = createContext<Ctx | null>(null);
// Separate because it changes about 8 times a second: only the progress ring should re-render that often.
const ProgressCtx = createContext(0);

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const player = useRef<AudioPlayer | null>(null);
  const [current, setCurrent] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const currentRef = useRef<string | null>(null);
  const currentUrlRef = useRef<string | null>(null);
  const pausedByLeaveRef = useRef<{ key: string; url: string } | null>(null);
  const lastProgressEmit = useRef(0);
  const isAppActiveRef = useRef(
    AppState.currentState === 'active' &&
      (Platform.OS !== 'web' || typeof document === 'undefined' || !document.hidden),
  );

  const stop = useCallback(() => {
    pausedByLeaveRef.current = null;
    player.current?.pause();
    currentRef.current = null;
    currentUrlRef.current = null;
    setCurrent(null);
    setProgress(0);
  }, []);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false }).catch(() => {});
    const p = createAudioPlayer(null);
    player.current = p;
    const sub = p.addListener('playbackStatusUpdate', (s) => {
      if (s.didJustFinish) {
        pausedByLeaveRef.current = null;
        currentRef.current = null;
        currentUrlRef.current = null;
        setCurrent(null);
        setProgress(0);
        return;
      }
      if (currentRef.current && s.duration && s.duration > 0) {
        const now = Date.now();
        if (now - lastProgressEmit.current >= 120) {
          lastProgressEmit.current = now;
          const pct = Math.max(0, Math.min(1, (s.currentTime ?? 0) / s.duration));
          setProgress(pct);
        }
      }
    });
    return () => {
      sub.remove();
      p.remove();
    };
  }, []);

  // Pause audio in-place whenever the app leaves the foreground (including Android Recents / iOS App Switcher),
  // and resume right where it left off if the user comes straight back.
  useEffect(() => {
    const pauseInPlace = () => {
      if (currentRef.current && currentUrlRef.current) {
        pausedByLeaveRef.current = { key: currentRef.current, url: currentUrlRef.current };
        player.current?.pause();
      }
    };
    const pauseForLeave = () => {
      isAppActiveRef.current = false;
      pauseInPlace();
    };
    const markActive = () => {
      const active =
        Platform.OS !== 'web' || typeof document === 'undefined' || !document.hidden;
      isAppActiveRef.current = active;
      if (active && pausedByLeaveRef.current && currentRef.current === pausedByLeaveRef.current.key) {
        pausedByLeaveRef.current = null;
        player.current?.play();
      }
    };

    const stateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        markActive();
      } else {
        pauseForLeave();
      }
    });

    // On Android, 'blur' fires immediately when swiping up to Recents, BUT also when a React Native
    // Modal dialog (like FriendHistorySheet) opens over the Activity. Pause in-place without flipping
    // isAppActiveRef false so pressing Play or auto-playing inside Modals continues to work.
    const blurSub = Platform.OS === 'android' ? AppState.addEventListener('blur', pauseInPlace) : null;
    const focusSub = Platform.OS === 'android' ? AppState.addEventListener('focus', markActive) : null;

    if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof window !== 'undefined') {
      const onVisibility = () => {
        if (document.hidden) pauseForLeave();
        else markActive();
      };
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('pagehide', pauseForLeave);
      window.addEventListener('blur', pauseForLeave);
      window.addEventListener('focus', markActive);

      return () => {
        stateSub.remove();
        blurSub?.remove();
        focusSub?.remove();
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('pagehide', pauseForLeave);
        window.removeEventListener('blur', pauseForLeave);
        window.removeEventListener('focus', markActive);
      };
    }

    return () => {
      stateSub.remove();
      blurSub?.remove();
      focusSub?.remove();
    };
  }, []);

  const play = useCallback((key: string, url: string) => {
    if (Platform.OS === 'web' && typeof document !== 'undefined' && document.hidden) return;
    if (Platform.OS !== 'web' && AppState.currentState !== 'active') return;
    const p = player.current;
    if (!p) return;
    isAppActiveRef.current = true;
    pausedByLeaveRef.current = null;
    if (currentRef.current !== key) {
      p.replace({ uri: url });
      setProgress(0);
    } else {
      p.seekTo(0);
      setProgress(0);
    }
    p.play();
    currentRef.current = key;
    currentUrlRef.current = url;
    setCurrent(key);
  }, []);

  const toggle = useCallback(
    (key: string, url: string) => (currentRef.current === key ? stop() : play(key, url)),
    [play, stop],
  );

  const value = useMemo(
    () => ({ current, play, toggle, stop }),
    [current, play, toggle, stop],
  );
  return (
    <AudioCtx.Provider value={value}>
      <ProgressCtx.Provider value={progress}>{children}</ProgressCtx.Provider>
    </AudioCtx.Provider>
  );
}

/** 0..1 playback progress of the current preview. Re-renders often, so use it only in small components. */
export function useAudioProgress(): number {
  return useContext(ProgressCtx);
}

export function useAudio(): Ctx {
  const ctx = useContext(AudioCtx);
  if (!ctx) throw new Error('useAudio outside AudioProvider');
  return ctx;
}
