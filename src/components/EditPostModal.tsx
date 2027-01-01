import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { useAudio } from '../lib/audio';
import { resizeImageToJpegBytes } from '../lib/imageUpload';
import { formatDay } from '../lib/israelTime';
import { largeArtwork, searchSongs, type Track } from '../lib/itunes';
import {
  deleteMyPost,
  editMyPost,
  errorMessage,
  supabase,
  type Post,
  type Profile,
  type WeeklyPostChangeStatus,
} from '../lib/supabase';
import { useTheme } from '../lib/theme';
import { LibraryPickerModal } from './LibraryPickerModal';
import { PostPreviewModal } from './PostPreviewModal';
import { SongRow } from './SongRow';
import { Button } from './ui';
import { radius, space } from '../theme';

type EditablePost = Post & { photoUrl?: string };

export function EditPostModal({
  visible,
  post,
  userId,
  me,
  weeklyStatus,
  onClose,
  onSaved,
  onDeleted,
}: {
  visible: boolean;
  post: EditablePost | null;
  userId: string;
  me?: Profile | null;
  weeklyStatus: WeeklyPostChangeStatus | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onDeleted: (wasToday: boolean) => Promise<void> | void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { current: currentAudio, toggle: toggleAudio, stop } = useAudio();

  const [newPhotoUri, setNewPhotoUri] = useState<string | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [caption, setCaption] = useState('');
  const [captionFocused, setCaptionFocused] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  const alreadyUsed = !!weeklyStatus?.used;

  useEffect(() => {
    if (!visible || !post) return;
    setNewPhotoUri(null);
    setTrack({
      trackId: post.track_id,
      trackName: post.track_name,
      artistName: post.artist_name,
      artworkUrl100: post.artwork_url ?? '',
      previewUrl: post.preview_url,
      trackViewUrl: post.track_view_url ?? undefined,
    });
    setCaption(post.caption ?? '');
    setQuery('');
    setResults([]);
    setError(null);
    setCaptionFocused(false);
  }, [visible, post]);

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

  useEffect(() => {
    if (!visible || track) return;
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
  }, [visible, query, track]);

  const displayedPhotoUri = newPhotoUri ?? post?.photoUrl ?? null;

  async function pickCamera() {
    setError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError('Camera permission is needed to take a photo.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (res.canceled || !res.assets[0]) return;
    setNewPhotoUri(res.assets[0].uri);
  }

  async function pickSystemLibrary() {
    setError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Photo access is needed to pick a photo.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (res.canceled || !res.assets[0]) return;
    setNewPhotoUri(res.assets[0].uri);
  }

  function openLibrary() {
    if (Platform.OS === 'web') pickSystemLibrary();
    else setLibraryOpen(true);
  }

  async function handleSave() {
    if (!post || !track?.previewUrl || alreadyUsed) return;
    setSaving(true);
    setError(null);
    stop();
    let uploadedPath: string | null = null;
    try {
      let nextPhotoPath = post.photo_path;
      if (newPhotoUri) {
        const bytes = await resizeImageToJpegBytes(newPhotoUri, 960, 0.72);
        const path = `${userId}/${Date.now()}.jpg`;
        const { error: upErr } = await supabase.storage
          .from('photos')
          .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
        if (upErr) throw upErr;
        uploadedPath = path;
        nextPhotoPath = path;
      }

      const res = await editMyPost({
        postId: post.id,
        photoPath: nextPhotoPath,
        trackId: track.trackId,
        trackName: track.trackName,
        artistName: track.artistName,
        artworkUrl: largeArtwork(track.artworkUrl100) ?? track.artworkUrl100 ?? null,
        previewUrl: track.previewUrl,
        trackViewUrl: track.trackViewUrl ?? null,
        caption: caption.trim() || null,
      });

      if (uploadedPath && res.old_photo_path && res.old_photo_path !== uploadedPath) {
        supabase.storage.from('photos').remove([res.old_photo_path]).catch(() => {});
      }

      await onSaved();
      onClose();
    } catch (e) {
      if (uploadedPath) {
        supabase.storage.from('photos').remove([uploadedPath]).catch(() => {});
      }
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete() {
    if (!post || alreadyUsed) return;
    Alert.alert(
      'Delete this post?',
      'This uses your 1 weekly post change and cannot be undone. Your weekly allowance resets on Sunday.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete post',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            setError(null);
            stop();
            try {
              const res = await deleteMyPost(post.id);
              if (res.photo_path) {
                supabase.storage.from('photos').remove([res.photo_path]).catch(() => {});
              }
              await onDeleted(!!res.was_today);
              onClose();
            } catch (e) {
              setError(errorMessage(e));
            } finally {
              setDeleting(false);
            }
          },
        },
      ],
    );
  }

  const isSearchingSong = keyboardOpen && !track;
  const isEditingCaption = keyboardOpen && captionFocused;

  return (
    <Modal
      visible={visible && !!post}
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => {
        stop();
        onClose();
      }}
    >
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: colors.bg, paddingTop: insets.top + space(2) }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.header, { borderBottomColor: colors.border }]}>
          <Pressable
            onPress={() => {
              stop();
              onClose();
            }}
            hitSlop={10}
          >
            <Text style={{ color: colors.textDim, fontSize: 16, fontWeight: '500' }}>Cancel</Text>
          </Pressable>
          <View style={{ alignItems: 'center' }}>
            <Text style={[styles.title, { color: colors.text }]}>Edit post</Text>
            {post ? (
              <Text style={{ color: colors.textDim, fontSize: 11 }}>{formatDay(post.post_date)}</Text>
            ) : null}
          </View>
          <View style={{ width: 52 }} />
        </View>

        <View
          style={[
            styles.allowanceBanner,
            { backgroundColor: alreadyUsed ? colors.dangerSoft : colors.accentSoft },
          ]}
        >
          <Text
            style={{
              color: alreadyUsed ? colors.danger : colors.accent,
              fontSize: 12,
              fontWeight: '600',
              textAlign: 'center',
            }}
          >
            {alreadyUsed
              ? 'Weekly change already used — resets Sunday.'
              : 'You get 1 weekly post change (edit or delete). Saving or deleting uses it for this week.'}
          </Text>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: space(4) }}
        >
          {!isSearchingSong && !isEditingCaption ? (
            <View style={{ marginTop: space(3), gap: space(2) }}>
              <Text style={[styles.stepLabel, { color: colors.text }]}>1 · PHOTO</Text>
              <View style={[styles.photoCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {displayedPhotoUri ? (
                  <View style={styles.photoRow}>
                    <Image
                      source={{ uri: displayedPhotoUri }}
                      style={[styles.photoThumb, { backgroundColor: colors.bg, borderColor: colors.border }]}
                      contentFit="contain"
                    />
                    <View style={{ flex: 1, gap: space(2) }}>
                      <Button
                        label="Camera"
                        onPress={pickCamera}
                        variant="secondary"
                        disabled={alreadyUsed}
                        style={{ minHeight: 42 }}
                      />
                      <Button
                        label="Library"
                        onPress={openLibrary}
                        variant="secondary"
                        disabled={alreadyUsed}
                        style={{ minHeight: 42 }}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {track && !isEditingCaption ? (
            <View style={{ marginTop: space(4), gap: space(2) }}>
              <Text style={[styles.stepLabel, { color: colors.text }]}>2 · SONG</Text>
              <SongRow
                playKey={`edit-${track.trackId}`}
                trackName={track.trackName}
                artistName={track.artistName}
                artworkUrl={largeArtwork(track.artworkUrl100) ?? track.artworkUrl100}
                previewUrl={track.previewUrl ?? ''}
                showLinks={false}
              />
              {!alreadyUsed ? (
                <Button
                  label="Choose a different song"
                  variant="ghost"
                  onPress={() => {
                    stop();
                    setTrack(null);
                  }}
                />
              ) : null}
            </View>
          ) : !track ? (
            <View style={{ marginTop: space(3), gap: space(2) }}>
              <Text style={[styles.stepLabel, { color: colors.accent }]}>2 · SONG</Text>
              <View
                style={[
                  styles.searchBar,
                  { backgroundColor: colors.surface, borderColor: colors.accent },
                ]}
              >
                <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
                  <Circle cx={11} cy={11} r={7} stroke={colors.accent} strokeWidth={2.2} />
                  <Path d="M20 20l-3.5-3.5" stroke={colors.accent} strokeWidth={2.2} strokeLinecap="round" />
                </Svg>
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search songs or artists…"
                  placeholderTextColor={colors.textDim}
                  style={[styles.searchInput, { color: colors.text }]}
                  autoCorrect={false}
                  autoCapitalize="none"
                  returnKeyType="search"
                />
                {query.length > 0 ? (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Text style={{ color: colors.textDim, fontSize: 18, fontWeight: '600' }}>×</Text>
                  </Pressable>
                ) : null}
              </View>

              {searching ? <ActivityIndicator color={colors.accent} style={{ marginTop: space(3) }} /> : null}

              {results.length > 0 ? (
                <View style={[styles.resultsCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <FlatList
                    data={results}
                    scrollEnabled={false}
                    keyExtractor={(t) => String(t.trackId)}
                    ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border }]} />}
                    renderItem={({ item }) => {
                      const previewKey = `edit-search-${item.trackId}`;
                      const isPreviewing = currentAudio === previewKey;
                      return (
                        <Pressable
                          onPress={() => {
                            Keyboard.dismiss();
                            stop();
                            setTrack(item);
                          }}
                          style={({ pressed }) => [styles.result, pressed && { backgroundColor: colors.surfaceHigh }]}
                        >
                          <Image
                            source={{ uri: item.artworkUrl100 }}
                            style={[styles.resultArt, { backgroundColor: colors.surfaceHigh }]}
                          />
                          <View style={{ flex: 1 }}>
                            <Text numberOfLines={1} style={{ color: isPreviewing ? colors.accent : colors.text, fontSize: 15, fontWeight: '600' }}>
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
                              style={[styles.previewBtn, { backgroundColor: isPreviewing ? colors.accent : colors.surfaceHigh }]}
                            >
                              <Svg width={11} height={11} viewBox="0 0 14 14">
                                {isPreviewing ? (
                                  <Path d="M3 2h3v10H3zM8 2h3v10H8z" fill={colors.accentText} />
                                ) : (
                                  <Path d="M4 2.2 L12 7 L4 11.8 Z" fill={colors.text} />
                                )}
                              </Svg>
                            </Pressable>
                          ) : null}
                        </Pressable>
                      );
                    }}
                  />
                </View>
              ) : null}
            </View>
          ) : null}

          {track && !isSearchingSong ? (
            <View style={{ marginTop: space(4), gap: space(2) }}>
              <View style={styles.stepRow}>
                <Text style={[styles.stepLabel, { color: colors.text }]}>3 · CAPTION (OPTIONAL)</Text>
                {caption.length > 0 ? (
                  <Text style={{ color: colors.textDim, fontSize: 11 }}>{caption.length}/280</Text>
                ) : null}
              </View>
              <TextInput
                value={caption}
                onChangeText={setCaption}
                onFocus={() => setCaptionFocused(true)}
                onBlur={() => setCaptionFocused(false)}
                editable={!alreadyUsed}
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
        </ScrollView>

        {error ? (
          <View style={[styles.errorBox, { backgroundColor: colors.dangerSoft }]}>
            <Text style={{ color: colors.danger, fontSize: 13 }}>{error}</Text>
          </View>
        ) : null}

        {!isSearchingSong ? (
          <View style={{ gap: space(2), paddingBottom: Math.max(insets.bottom, space(4)) }}>
            {displayedPhotoUri ? (
              <Button
                label="Preview post"
                variant="secondary"
                onPress={() => setPreviewOpen(true)}
                style={{ minHeight: 46 }}
              />
            ) : null}
            <Button
              label="Save changes"
              variant="primary"
              onPress={handleSave}
              disabled={alreadyUsed || !track?.previewUrl || deleting}
              loading={saving}
              arrow={!alreadyUsed}
            />
            {!alreadyUsed ? (
              <Pressable
                onPress={confirmDelete}
                disabled={saving || deleting}
                style={({ pressed }) => [
                  styles.deleteBtn,
                  { backgroundColor: colors.dangerSoft, borderColor: colors.border },
                  pressed && { opacity: 0.78 },
                ]}
              >
                <Text style={{ color: colors.danger, fontSize: 14, fontWeight: '600' }}>
                  {deleting ? 'Deleting…' : 'Delete post'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <PostPreviewModal
          visible={previewOpen}
          photoUri={displayedPhotoUri}
          track={track}
          caption={caption}
          me={me}
          posting={saving}
          shareLabel="Save changes"
          onShare={alreadyUsed ? undefined : handleSave}
          onClose={() => {
            stop();
            setPreviewOpen(false);
          }}
        />

        <LibraryPickerModal
          visible={libraryOpen}
          onSelect={(uri) => setNewPhotoUri(uri)}
          onOpenSystemPicker={pickSystemLibrary}
          onClose={() => setLibraryOpen(false)}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: space(4) },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: space(3),
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  allowanceBanner: {
    marginTop: space(3),
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
  },
  stepRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.7 },
  photoCard: { borderRadius: radius.lg, borderWidth: 1, padding: space(3) },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space(3) },
  photoThumb: {
    width: '40%',
    aspectRatio: 1,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    height: 50,
  },
  searchInput: { flex: 1, height: 46, fontSize: 16, paddingVertical: 0 },
  resultsCard: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sep: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  result: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: 10, paddingHorizontal: 12 },
  resultArt: { width: 42, height: 42, borderRadius: 10 },
  previewBtn: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  captionInput: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    minHeight: 52,
    maxHeight: 120,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  errorBox: {
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
  },
  deleteBtn: {
    minHeight: 44,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
