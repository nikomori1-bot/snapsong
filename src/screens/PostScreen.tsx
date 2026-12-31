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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { deleteDraftPhoto, draftPhotoExists, persistDraftPhoto } from '../lib/draftFiles';
import { resizeImageToJpegBytes } from '../lib/imageUpload';
import { largeArtwork, searchSongs, type Track } from '../lib/itunes';
import { notifyFriends } from '../lib/notifications';
import { errorMessage, supabase, type Profile } from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { LibraryPickerModal } from '../components/LibraryPickerModal';
import { PhotoViewerModal } from '../components/PhotoViewerModal';
import { PostPreviewModal } from '../components/PostPreviewModal';
import { SongRow } from '../components/SongRow';
import { Button } from '../components/ui';
import { TAB_BAR_CLEARANCE, radius, space } from '../theme';

const DRAFT_KEY = 'snapsong.draftPost';
const DRAFT_TTL_MS = 10 * 60 * 1000; // Keep unsent drafts for 10 minutes.

type DraftPost = {
  photoUri: string | null;
  track: Track | null;
  caption?: string;
  savedAt: number;
};

async function saveDraft(photoUri: string | null, track: Track | null, caption = '') {
  try {
    if (!photoUri && !track && !caption.trim()) {
      await AsyncStorage.removeItem(DRAFT_KEY);
      return;
    }
    const payload: DraftPost = { photoUri, track, caption, savedAt: Date.now() };
    await AsyncStorage.setItem(DRAFT_KEY, JSON.stringify(payload));
  } catch {
    // Non-fatal; posting still works without draft persistence.
  }
}

async function clearDraft(photoUri?: string | null) {
  try {
    await AsyncStorage.removeItem(DRAFT_KEY);
    deleteDraftPhoto(photoUri);
  } catch {
    // Ignore cleanup errors.
  }
}

export function PostScreen({ userId, me, onPosted }: { userId: string; me?: Profile | null; onPosted: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { current: currentAudio, toggle: toggleAudio, stop } = useAudio();
  const [photo, setPhoto] = useState<string | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [caption, setCaption] = useState('');
  const [captionFocused, setCaptionFocused] = useState(false);
  const [draftNote, setDraftNote] = useState<string | null>(null);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const [postPreviewOpen, setPostPreviewOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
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

  // Restore any unsent draft photo/song/caption saved within the last 10 minutes.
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
        if (draft.photoUri && draftPhotoExists(draft.photoUri)) {
          setPhoto(draft.photoUri);
          restored = true;
        }
        if (draft.track?.previewUrl) {
          setTrack(draft.track);
          restored = true;
        }
        if (draft.caption?.trim()) {
          setCaption(draft.caption);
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

  function applyPickedUri(pickedUri: string) {
    const storedUri = persistDraftPhoto(pickedUri, photo);
    setPhoto(storedUri);
    saveDraft(storedUri, track, caption);
  }

  function openLibrary() {
    setError(null);
    setDraftNote(null);
    if (Platform.OS === 'web') {
      pick(false);
    } else {
      setLibraryOpen(true);
    }
  }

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

    applyPickedUri(res.assets[0].uri);
  }

  function selectTrack(next: Track | null) {
    Keyboard.dismiss();
    stop();
    setTrack(next);
    setDraftNote(null);
    saveDraft(photo, next, caption);
  }

  async function removePhoto() {
    const old = photo;
    setPhoto(null);
    setDraftNote(null);
    deleteDraftPhoto(old);
    await saveDraft(null, track, caption);
  }

  async function share() {
    if (!photo || !track?.previewUrl) return;
    setPosting(true);
    setError(null);
    stop();
    try {
      const bytes = await resizeImageToJpegBytes(photo, 960, 0.72);

      const path = `${userId}/${Date.now()}.jpg`;
      const { error: upErr } = await supabase.storage
        .from('photos')
        .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
      if (upErr) throw upErr;

      const baseRow: Record<string, unknown> = {
        user_id: userId,
        photo_path: path,
        track_id: track.trackId,
        track_name: track.trackName,
        artist_name: track.artistName,
        artwork_url: largeArtwork(track.artworkUrl100) ?? null,
        preview_url: track.previewUrl,
        track_view_url: track.trackViewUrl ?? null,
      };
      const cleanCaption = caption.trim() || null;

      let res = await supabase
        .from('posts')
        .insert(cleanCaption ? { ...baseRow, caption: cleanCaption } : baseRow)
        .select('id')
        .single();

      // Fall back cleanly if the caption column hasn't been added to Supabase yet.
      if (res.error && cleanCaption && res.error.message?.includes('caption')) {
        res = await supabase.from('posts').insert(baseRow).select('id').single();
      }

      if (res.error) {
        await supabase.storage.from('photos').remove([path]);
        if (res.error.code === '23505') throw new Error("You've already posted today. A new day starts at midnight Israel time.");
        throw res.error;
      }

      notifyFriends(res.data.id);
      await clearDraft(photo);
      setPhoto(null);
      setTrack(null);
      setCaption('');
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
  const isEditingCaption = keyboardOpen && captionFocused;
  const needSongNow = !!photo && !track;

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
            {photo && track
              ? 'Ready to share with friends.'
              : photo
                ? 'Now search for a song to pair with your photo.'
                : 'Step 1: Add a photo · Step 2: Pick a song.'}
          </Text>
        ) : null}
      </View>

      {draftNote && !isSearchingSong ? (
        <View style={[styles.draftBanner, { backgroundColor: colors.accentSoft }]}>
          <Text style={{ color: colors.accent, fontSize: 13 }}>{draftNote}</Text>
        </View>
      ) : null}

      {!isSearchingSong && !isEditingCaption ? (
        <View style={{ marginTop: space(4), gap: space(2) }}>
          <View style={styles.stepRow}>
            <Text style={[styles.stepLabel, { color: photo ? colors.accent : colors.text }]}>
              1 · PHOTO
            </Text>
            {photo ? (
              <View style={[styles.donePill, { backgroundColor: colors.accentSoft }]}>
                <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>Added</Text>
              </View>
            ) : null}
          </View>

          <View
            style={[
              styles.photoCard,
              {
                backgroundColor: colors.surface,
                borderColor: photo ? colors.border : colors.borderStrong,
              },
            ]}
          >
            {photo ? (
              <View style={styles.photoFilledWrap}>
                <Pressable
                  onPress={() => setPhotoViewerOpen(true)}
                  style={({ pressed }) => [
                    styles.photoBox,
                    { backgroundColor: colors.bg, borderColor: colors.borderStrong },
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="View full photo"
                >
                  <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" />
                  <View pointerEvents="none" style={styles.expandBadge}>
                    <Svg width={12} height={12} viewBox="0 0 24 24" fill="none">
                      <Path
                        d="M15 4h5v5M9 20H4v-5M20 4l-6.5 6.5M4 20l6.5-6.5"
                        stroke="#FFFFFF"
                        strokeWidth={2.4}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </Svg>
                  </View>
                </Pressable>
                <View style={styles.photoFilledActions}>
                  <View style={styles.photoFilledRow}>
                    <Button
                      label="Camera"
                      onPress={() => pick(true)}
                      variant="secondary"
                      style={{ flex: 1, minHeight: 42, paddingHorizontal: space(3) }}
                    />
                    <Button
                      label="Library"
                      onPress={openLibrary}
                      variant="secondary"
                      style={{ flex: 1, minHeight: 42, paddingHorizontal: space(3) }}
                    />
                  </View>
                  <Pressable
                    onPress={removePhoto}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.removeBtn,
                      { backgroundColor: colors.dangerSoft, borderColor: colors.border },
                      pressed && { opacity: 0.72 },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Remove photo"
                  >
                    <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '600' }}>
                      Remove photo
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View style={styles.photoEmptyWrap}>
                <View
                  style={[
                    styles.photoEmptyIcon,
                    { backgroundColor: colors.accentSoft, borderColor: colors.borderStrong },
                  ]}
                >
                  <Svg width={24} height={24} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-1.8A1.5 1.5 0 0 1 10.6 3.6h2.8a1.5 1.5 0 0 1 1.2.6L15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
                      stroke={colors.accent}
                      strokeWidth={1.8}
                      strokeLinejoin="round"
                    />
                    <Circle cx={12} cy={12.5} r={3.2} stroke={colors.accent} strokeWidth={1.8} />
                  </Svg>
                </View>
                <View style={styles.photoEmptyBtns}>
                  <Button
                    label="Take photo"
                    onPress={() => pick(true)}
                    variant="primary"
                    style={{ flex: 1, minHeight: 46 }}
                  />
                  <Button
                    label="From library"
                    onPress={openLibrary}
                    variant="secondary"
                    style={{ flex: 1, minHeight: 46 }}
                  />
                </View>
              </View>
            )}
          </View>
        </View>
      ) : null}

      {track && !isEditingCaption ? (
        <View style={{ marginTop: space(4), gap: space(2) }}>
          <View style={styles.stepRow}>
            <Text style={[styles.stepLabel, { color: colors.accent }]}>2 · SONG</Text>
            <View style={[styles.donePill, { backgroundColor: colors.accentSoft }]}>
              <Text style={{ color: colors.accent, fontSize: 11, fontWeight: '700' }}>Added</Text>
            </View>
          </View>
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
        <View style={{ flex: 1, marginTop: space(isSearchingSong ? 3 : 4), gap: space(2) }}>
          {!isSearchingSong ? (
            <View style={styles.stepRow}>
              <Text style={[styles.stepLabel, { color: needSongNow ? colors.accent : colors.text }]}>
                2 · SONG
              </Text>
              {needSongNow ? (
                <View style={[styles.donePill, { backgroundColor: colors.accent }]}>
                  <Text style={{ color: colors.accentText, fontSize: 11, fontWeight: '700' }}>
                    Next step
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
          <View
            style={[
              styles.searchBar,
              {
                backgroundColor: needSongNow ? colors.surface : colors.surfaceHigh,
                borderColor: focused || needSongNow ? colors.accent : colors.borderStrong,
              },
            ]}
          >
            <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
              <Circle
                cx={11}
                cy={11}
                r={7}
                stroke={focused || needSongNow ? colors.accent : colors.textDim}
                strokeWidth={2.2}
              />
              <Path
                d="M20 20l-3.5-3.5"
                stroke={focused || needSongNow ? colors.accent : colors.textDim}
                strokeWidth={2.2}
                strokeLinecap="round"
              />
            </Svg>
            <TextInput
              value={query}
              onChangeText={setQuery}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={needSongNow ? 'Tap to search for a song…' : 'Search songs or artists…'}
              placeholderTextColor={needSongNow ? colors.text : colors.textDim}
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
                <Text style={{ color: colors.textDim, fontSize: 18, fontWeight: '600', paddingHorizontal: 4 }}>
                  ×
                </Text>
              </Pressable>
            ) : null}
          </View>

          {searching ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
          ) : results.length === 0 && query.trim().length >= 2 ? (
            <Text style={{ color: colors.textDim, fontSize: 13, marginTop: space(2), paddingHorizontal: space(1) }}>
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
                renderItem={({ item }) => {
                  const previewKey = `search-${item.trackId}`;
                  const isPreviewing = currentAudio === previewKey;
                  return (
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
                        <Text numberOfLines={1} style={[styles.resultTitle, { color: isPreviewing ? colors.accent : colors.text }]}>
                          {item.trackName}
                        </Text>
                        <Text numberOfLines={1} style={{ color: colors.textDim, fontSize: 13 }}>
                          {item.artistName}
                        </Text>
                      </View>
                      {item.previewUrl ? (
                        <Pressable
                          onPress={(e) => {
                            e.stopPropagation?.();
                            toggleAudio(previewKey, item.previewUrl!);
                          }}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`${isPreviewing ? 'Pause' : 'Preview'} ${item.trackName}`}
                          style={({ pressed }) => [
                            styles.previewBtn,
                            {
                              backgroundColor: isPreviewing ? colors.accent : colors.surfaceHigh,
                              borderColor: isPreviewing ? colors.accent : colors.border,
                            },
                            pressed && { opacity: 0.78 },
                          ]}
                        >
                          {isPreviewing ? (
                            <Svg width={11} height={11} viewBox="0 0 14 14">
                              <Path d="M3 2h3v10H3zM8 2h3v10H8z" fill={colors.accentText} />
                            </Svg>
                          ) : (
                            <Svg width={11} height={11} viewBox="0 0 14 14">
                              <Path d="M4 2.2 L12 7 L4 11.8 Z" fill={colors.text} />
                            </Svg>
                          )}
                        </Pressable>
                      ) : null}
                      <View style={[styles.pickPill, { backgroundColor: colors.accentSoft }]}>
                        <Text style={{ color: colors.accent, fontSize: 12, fontWeight: '700' }}>Pick</Text>
                      </View>
                    </Pressable>
                  );
                }}
              />
            </View>
          ) : null}
        </View>
      )}

      {track && !isSearchingSong ? (
        <View style={{ marginTop: space(3), gap: space(2) }}>
          <View style={styles.stepRow}>
            <Text style={[styles.stepLabel, { color: caption.trim() ? colors.accent : colors.textDim }]}>
              3 · CAPTION (OPTIONAL)
            </Text>
            {caption.length > 0 ? (
              <Text style={{ color: colors.textDim, fontSize: 11 }}>{caption.length}/280</Text>
            ) : null}
          </View>
          <TextInput
            value={caption}
            onChangeText={(t) => {
              setCaption(t);
              saveDraft(photo, track, t);
            }}
            onFocus={() => setCaptionFocused(true)}
            onBlur={() => setCaptionFocused(false)}
            placeholder="Write a caption…"
            placeholderTextColor={colors.textDim}
            multiline
            maxLength={280}
            style={[
              styles.captionInput,
              {
                backgroundColor: colors.surface,
                color: colors.text,
                borderColor: captionFocused ? colors.accent : colors.border,
              },
            ]}
          />
        </View>
      ) : null}

      {track ? <View style={{ flex: 1 }} /> : null}
      {error ? (
        <View style={[styles.alertError, { backgroundColor: colors.dangerSoft }]}>
          <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
        </View>
      ) : null}
      {!isSearchingSong ? (
        <View style={{ gap: space(2), marginBottom: insets.bottom + TAB_BAR_CLEARANCE - 16 }}>
          {photo ? (
            <Button
              label="Preview post"
              onPress={() => setPostPreviewOpen(true)}
              variant="secondary"
              style={{ minHeight: 46 }}
            />
          ) : null}
          <Button
            label={photo && track ? 'Share with friends' : photo ? 'Pick a song to post' : 'Add a photo to post'}
            onPress={share}
            disabled={!photo || !track}
            loading={posting}
            variant="primary"
            arrow={!!(photo && track)}
          />
        </View>
      ) : null}

      <PhotoViewerModal
        visible={photoViewerOpen && !!photo}
        photoUrl={photo ?? undefined}
        label="Your photo"
        onClose={() => setPhotoViewerOpen(false)}
      />

      <PostPreviewModal
        visible={postPreviewOpen}
        photoUri={photo}
        track={track}
        caption={caption}
        me={me}
        posting={posting}
        onShare={share}
        onClose={() => {
          stop();
          setPostPreviewOpen(false);
        }}
      />

      <LibraryPickerModal
        visible={libraryOpen}
        onSelect={applyPickedUri}
        onOpenSystemPicker={() => pick(false)}
        onClose={() => setLibraryOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space(4) },
  header: { paddingTop: space(1) },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.7 },
  subtitle: { fontSize: 13, marginTop: space(1), lineHeight: 18 },
  draftBanner: {
    marginTop: space(3),
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space(1),
  },
  stepLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  donePill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  photoCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: space(3),
  },
  photoEmptyWrap: {
    alignItems: 'center',
    gap: space(3),
    paddingVertical: space(2),
  },
  photoEmptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoEmptyBtns: {
    flexDirection: 'row',
    gap: space(2),
    alignSelf: 'stretch',
  },
  photoFilledWrap: {
    flexDirection: 'row',
    gap: space(3),
    alignItems: 'center',
  },
  photoBox: {
    width: '38%',
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  expandBadge: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFilledActions: {
    flex: 1,
    gap: space(2),
  },
  photoFilledRow: {
    flexDirection: 'row',
    gap: space(2),
  },
  removeBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    height: 52,
  },
  searchInput: {
    flex: 1,
    height: 48,
    fontSize: 16,
    paddingVertical: 0,
    includeFontPadding: false,
  },
  resultsCard: {
    flex: 1,
    marginTop: space(1),
    marginBottom: space(3),
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  result: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: 10, paddingHorizontal: 12 },
  resultArt: { width: 42, height: 42, borderRadius: 10 },
  resultTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.1 },
  previewBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickPill: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: radius.pill },
  captionInput: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    minHeight: 46,
    maxHeight: 110,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  alertError: {
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
  },
});
