import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_THEME_ID, getTheme, type Palette, type ThemeId, type ThemePreset } from '../theme';

const STORAGE_KEY = 'snapsong.themeId';

type ThemeCtx = {
  theme: ThemePreset;
  themeId: ThemeId;
  colors: Palette;
  isDark: boolean;
  setThemeId: (id: ThemeId) => void;
};

const Ctx = createContext<ThemeCtx>({
  theme: getTheme(DEFAULT_THEME_ID),
  themeId: DEFAULT_THEME_ID,
  colors: getTheme(DEFAULT_THEME_ID).colors,
  isDark: true,
  setThemeId: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME_ID);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'ocean') setThemeIdState('blue');
        else if (
          saved &&
          ['ember', 'forest', 'amber', 'blue', 'mint', 'rose', 'violet', 'paper'].includes(saved)
        ) {
          setThemeIdState(saved as ThemeId);
        }
      })
      .catch(() => {});
  }, []);

  const setThemeId = useCallback((id: ThemeId) => {
    setThemeIdState(id);
    AsyncStorage.setItem(STORAGE_KEY, id).catch(() => {});
  }, []);

  const value = useMemo<ThemeCtx>(() => {
    const theme = getTheme(themeId);
    return {
      theme,
      themeId: theme.id,
      colors: theme.colors,
      isDark: theme.isDark,
      setThemeId,
    };
  }, [themeId, setThemeId]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): ThemeCtx {
  return useContext(Ctx);
}
