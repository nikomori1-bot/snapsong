import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { largeArtwork, searchSongs, type Track } from '../lib/itunes';
import { notifyFriends } from '../lib/notifications';
import { errorMessage, supabase } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { SongRow } from '../components/SongRow';
import { Button } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

const DRAFT_KEY = 'snapsong.draftPost';
const DRAFT_TTL_MS = 10 * 60 * 1000; // Keep unsent drafts for 10 minutes.

type DraftPost = {
  photoUri: string | null;
  track: Track | null;
  savedAt: number;
};

async function saveDraft(photoUri: string | null, track: Track | null) {
  try {
    if (!photoUri && !track) {
      await AsyncStorage.removeItem(DRAFT_KEY);
      return;
    }
    const payload: DraftPost = { photoUri, track, savedAt: Date.now() };
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Non-fatal; posting still works without draft persistence.
  }
}

async function clearDraft(photoUri?: string | null) {
  try {
    await AsyncStorage.removeItem(DRAFT_KEY);
    if (photoUri && photoUri.includes('snapsong-draft-')) {
      const f = new File(photoUri);
      if (f.exists) f.delete();
    }
  } catch {
    // Ignore cleanup errors.
  }
}

export function PostScreen({ userId, onPosted }: { userId: string; onPosted: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { stop } = useAudio();
  const [photo, setPhoto] = useState<string | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    const showEv = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEv = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEv, () => setKeyboardOpen(true));
    const h = Keyboard.addListener(hideEv, () => setKeyboardOpen(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  // Restore any unsent draft photo/song saved within the last 10 minutes.
  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(DRAFT_KEY)
      .then((raw) => {
        if (!raw || cancelled) return;
        const draft = JSON.parse(raw) as DraftPost;
        if (Date.now() - draft.savedAt > DRAFT_TTL_MS) {
          clearDraft(draft.photoUri);
          return;
        }
        let restored = false;
        if (draft.photoUri) {
          const f = new File(draft.photoUri);
          if (f.exists) {
            setPhoto(draft.photoUri);
            restored = true;
          }
        }
        if (draft.track?.previewUrl) {
          setTrack(draft.track);
          restored = true;
        }
        if (restored) {
          setDraftNote('Restored your unsent draft.');
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Debounced song search.
  useEffect(() => {
    if (track) return;
    if (query.trim().length < 2) {
      abort.current?.abort();
      setResults([]);
      setSearching(false);
      return;
    }
    const t = setTimeout(async () => {
      abort.current?.abort();
      const ctrl = new AbortController();
      abort.current = ctrl;
      setSearching(true);
      try {
        setResults(await searchSongs(query, ctrl.signal));
      } catch (e) {
        if (!ctrl.signal.aborted) setError(errorMessage(e));
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 320);
    return () => clearTimeout(t);
  }, [query, track]);

  async function pick(fromCamera: boolean) {
    setError(null);
    setDraftNote(null);
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(fromCamera ? 'Camera permission is needed to take a photo.' : 'Photo access is needed to pick a photo.');
      return;
    }
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    };
    const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (res.canceled || !res.assets[0]) return;

    const pickedUri = res.assets[0].uri;
    let storedUri = pickedUri;
    try {
      const dest = new File(Paths.document, `snapsong-draft-${Date.now()}.jpg`);
      new File(pickedUri).copy(dest);
      if (photo && photo.includes('snapsong-draft-')) {
        const old = new File(photo);
        if (old.exists) old.delete();
      }
      storedUri = dest.uri;
    } catch {
      // Fallback to picker URI if copying fails.
    }
    setPhoto(storedUri);
    saveDraft(storedUri, track);
  }

  function selectTrack(next: Track | null) {
    Keyboard.dismiss();
    setTrack(next);
    setDraftNote(null);
    saveDraft(photo, next);
  }

  async function removePhoto() {
    const old = photo;
    setPhoto(null);
    setDraftNote(null);
    if (old && old.includes('snapsong-draft-')) {
      try {
        const f = new File(old);
        if (f.exists) f.delete();
      } catch {
        // Ignore.
      }
    }
    await saveDraft(null, track);
  }

  async function share() {
    if (!photo || !track?.previewUrl) return;
    setPosting(true);
    setError(null);
    stop();
    try {
      const rendered = await ImageManipulator.manipulate(photo).resize({ width: 960 }).renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.72, format: SaveFormat.JPEG });
      const bytes = await new File(saved.uri).arrayBuffer();

      const path = `${userId}/${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage
        .from('photos')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
      if (upErr) throw upErr;

      const { data, error: insErr } = await supabase
        .from('posts')
        .insert({
          user_id: userId,
          photo_path: path,
          track_id: track.trackId,
          track_name: track.trackName,
          artist_name: track.artistName,
          artwork_url: largeArtwork(track.artworkUrl100) ?? null,
          preview_url: track.previewUrl,
          track_view_url: track.trackViewUrl ?? null,
        })
        .select('id')
        .single();
      if (insErr) {
        await supabase.storage.from('photos').remove([path]);
        if (insErr.code === '23505') throw new Error("You've already posted today. A new day starts at midnight Israel time.");
        throw insErr;
      }

      notifyFriends(data.id);
      await clearDraft(photo);
      setPhoto(null);
      setTrack(null);
      setDraftNote(null);
      setQuery('');
      onPosted();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPosting(false);
    }
  }

  const isSearchingSong = keyboardOpen && !track;

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top + space(3), backgroundColor: colors.bg }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.text }]}>
          {isSearchingSong ? 'Pick a song' : 'Post today'}
        </Text>
        {!isSearchingSong ? (
          <Text style={[styles.subtitle, { color: colors.textDim }]}>
            Any photo ratio works. Drafts stay saved for 10 min.
          </Text>
        ) : null}
      </View>

      {draftNote && !isSearchingSong ? (
        <View style={[styles.draftBanner, { backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.accent, fontSize: 13 }}>{draftNote}</Text>
        </View>
      ) : null}

      {!isSearchingSong ? (
        <View
          style={[
            styles.photoCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          {photo ? (
            <Pressable
              onPress={() => pick(false)}
              style={[styles.photoBox, { backgroundColor: colors.bg, borderColor: colors.borderStrong }]}
              accessibilityLabel="Change photo"
            >
              <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" />
            </Pressable>
          ) : (
            <View
              style={[
                styles.photoBox,
                styles.photoEmpty,
                { backgroundColor: colors.bg, borderColor: colors.borderStrong },
              ]}
            >
              <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '500' }}>No photo</Text>
            </View>
          )}
          <View style={styles.photoActions}>
            <Button label="Take photo" onPress={() => pick(true)} variant="secondary" />
            <Button label="From gallery" onPress={() => pick(false)} variant="secondary" />
            {photo ? (
              <Button label="Remove" onPress={removePhoto} variant="ghost" style={{ minHeight: 36 }} />
            ) : null}
          </View>
        </View>
      ) : null}

      {track ? (
        <View style={{ marginTop: space(5), gap: space(2) }}>
          <Text style={{ color: colors.textDim, fontSize: 12, fontWeight: '600', letterSpacing: 0.4 }}>
            SELECTED SONG
          </Text>
          <SongRow
            playKey={`pick-${track.trackId}`}
            trackName={track.trackName}
            artistName={track.artistName}
            artworkUrl={track.artworkUrl100}
            previewUrl={track.previewUrl!}
            showLinks={false}
          />
          <Button
            label="Choose a different song"
            variant="ghost"
            onPress={() => {
              stop();
              selectTrack(null);
            }}
          />
        </View>
      ) : (
        <View style={{ flex: 1, marginTop: space(isSearchingSong ? 3 : 4) }}>
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: colors.surfaceHigh,
                borderColor: focused ? colors.accent : 'transparent',
              },
            ]}
          >
            <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
              <Circle cx={11} cy={11} r={7} stroke={colors.textDim} strokeWidth={2.1} />
              <Path d="M20 20l-3.5-3.5" stroke={colors.textDim} strokeWidth={2.1} strokeLinecap="round" />
            </Svg>
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Search songs"
              placeholderTextColor={colors.textDim}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
              autoCorrect={false}
              autoCapitalize="none"
              autoComplete="off"
              importantForAutofill="no"
              multiline={false}
              numberOfLines={1}
              underlineColorAndroid="transparent"
              textAlignVertical="center"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel="Clear search">
                <Text style={{ color: colors.textDim, fontSize: 16, fontWeight: '600', paddingHorizontal: 4 }}>
                  ×
                </Text>
              </Pressable>
            ) : null}
          </View>

          {searching ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
          ) : results.length === 0 && query.trim().length < 2 ? (
            <Text style={{ color: colors.textDim, fontSize: 13, marginTop: space(3), paddingHorizontal: space(1) }}>
              Powered by iTunes free 30-second song previews.
            </Text>
          ) : results.length === 0 && query.trim().length >= 2 ? (
            <Text style={{ color: colors.textDim, fontSize: 13, marginTop: space(3), paddingHorizontal: space(1) }}>
              No matching songs found.
            </Text>
          ) : null}

          {results.length > 0 ? (
            <View
              style={[
                styles.resultsCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <FlatList
                data={results}
                keyExtractor={(t) => String(t.trackId)}
                keyboardShouldPersistTaps="handled"
                ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
                renderItem={({ item }) => (
                  <Pressable
                    onPress={() => selectTrack(item)}
                    style={({ pressed }) => [styles.result, pressed && { backgroundColor: colors.surfaceHigh }]}
                  >
                    <Image
                      source={{ uri: item.artworkUrl100 }}
                      cachePolicy="memory-disk"
                      style={[styles.resultArt, { backgroundColor: colors.surfaceHigh }]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text numberOfLines={1} style={[styles.resultTitle, { color: colors.text }]}>
                        {item.trackName}
                      </Text>
                      <Text numberOfLines={1} style={{ color: colors.textDim, fontSize: 13 }}>
                        {item.artistName}
                      </Text>
                    </View>
                    <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>Pick</Text>
                  </Pressable>
                )}
              />
            </View>
          ) : null}
        </View>
      )}

      {track ? <View style={{ flex: 1 }} /> : null}
      {error ? (
        <View style={[styles.alertError, { backgroundColor: colors.dangerSoft }]}>
          <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
        </View>
      ) : null}
      {!isSearchingSong ? (
        <Button
          label={photo && track ? 'Share with friends' : photo ? 'Pick a song to post' : 'Add a photo to post'}
          onPress={share}
          disabled={!photo || !track}
          loading={posting}
          style={{ marginBottom: insets.bottom + TAB_BAR_CLEARANCE - 16 }}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space(4) },
  header: { paddingTop: space(1) },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 13, marginTop: space(1), lineHeight: 18 },
  draftBanner: {
    marginTop: space(3),
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  photoCard: {
    flexDirection: 'row',
    gap: space(4),
    marginTop: space(4),
    alignItems: 'center',
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space(3),
  },
  photoBox: {
    width: '40%',
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  photoActions: { flex: 1, gap: space(2) },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingHorizontal: 14,
    height: 48,
  },
  searchInput: {
    flex: 1,
    height: 46,
    fontSize: 16,
    paddingVertical: 0,
    includeFontPadding: false,
  },
  resultsCard: {
    flex: 1,
    marginTop: space(3),
    marginBottom: space(3),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  result: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: 10, paddingHorizontal: 12 },
  resultArt: { width: 42, height: 42, borderRadius: 9 },
  resultTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  alertError: {
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
  },
});
