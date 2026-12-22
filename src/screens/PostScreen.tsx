import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAudio } from '../lib/audio';
import { largeArtwork, searchSongs, type Track } from '../lib/itunes';
import { notifyFriends } from '../lib/notifications';
import { errorMessage, supabase } from '../lib/supabase';
import { SongRow } from '../components/SongRow';
import { Button } from '../components/ui';
import { colors, radius, space, type } from '../theme';

export function PostScreen({ userId, onPosted }: { userId: string; onPosted: () => void }) {
  const insets = useSafeAreaInsets();
  const { stop } = useAudio();
  const [photo, setPhoto] = useState<string | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  // Debounced song search.
  useEffect(() => {
    if (track) return;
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
    }, 350);
    return () => clearTimeout(t);
  }, [query, track]);

  async function pick(fromCamera: boolean) {
    setError(null);
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(fromCamera ? 'Camera permission is needed to take a photo.' : 'Photo access is needed to pick a photo.');
      return;
    }
    // Keep the photo's natural aspect ratio — no forced cropping required.
    const opts: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    };
    const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  }

  async function share() {
    if (!photo || !track?.previewUrl) return;
    setPosting(true);
    setError(null);
    stop();
    try {
      // Resize width to 1080 (preserving original aspect ratio) for fast uploads.
      const rendered = await ImageManipulator.manipulate(photo).resize({ width: 1080 }).renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.78, format: SaveFormat.JPEG });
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
      setPhoto(null);
      setTrack(null);
      setQuery('');
      onPosted();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPosting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingTop: insets.top + space(3) }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.header}>
        <Text style={type.title}>Post today</Text>
        <Text style={[type.small, { marginTop: space(1) }]}>
          Any photo ratio works. Pair it with one song preview.
        </Text>
      </View>

      <View style={styles.photoCard}>
        {photo ? (
          <Pressable onPress={() => pick(false)} style={styles.photoBox} accessibilityLabel="Change photo">
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={28} />
            <View style={styles.photoDim} />
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="contain" />
          </Pressable>
        ) : (
          <View style={[styles.photoBox, styles.photoEmpty]}>
            <Text style={type.caption}>No photo</Text>
          </View>
        )}
        <View style={styles.photoActions}>
          <Button label="Take photo" onPress={() => pick(true)} variant="secondary" />
          <Button label="From gallery" onPress={() => pick(false)} variant="secondary" />
          {photo ? (
            <Button label="Remove" onPress={() => setPhoto(null)} variant="ghost" style={{ minHeight: 36 }} />
          ) : null}
        </View>
      </View>

      {track ? (
        <View style={{ marginTop: space(5), gap: space(2) }}>
          <Text style={type.caption}>SELECTED SONG</Text>
          <SongRow
            playKey={`pick-${track.trackId}`}
            trackName={track.trackName}
            artistName={track.artistName}
            artworkUrl={track.artworkUrl100}
            previewUrl={track.previewUrl!}
            showLinks={false}
          />
          <Button label="Choose a different song" variant="ghost" onPress={() => { stop(); setTrack(null); }} />
        </View>
      ) : (
        <View style={{ flex: 1, marginTop: space(5) }}>
          <TextInput
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search for today's song..."
            placeholderTextColor={colors.textDim}
            style={[styles.input, focused && styles.inputFocused]}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searching ? (
            <ActivityIndicator color={colors.accent} style={{ marginTop: space(4) }} />
          ) : results.length === 0 && query.trim().length < 2 ? (
            <Text style={[type.small, { marginTop: space(3), paddingHorizontal: space(1) }]}>
              Powered by iTunes free 30-second song previews.
            </Text>
          ) : null}
          <FlatList
            data={results}
            keyExtractor={(t) => String(t.trackId)}
            keyboardShouldPersistTaps="handled"
            style={{ marginTop: space(2) }}
            contentContainerStyle={{ paddingBottom: space(3) }}
            ItemSeparatorComponent={() => <View style={styles.sep} />}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => setTrack(item)}
                style={({ pressed }) => [styles.result, pressed && { backgroundColor: colors.surfaceHigh }]}
              >
                <Image source={{ uri: item.artworkUrl100 }} style={styles.resultArt} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.resultTitle}>{item.trackName}</Text>
                  <Text numberOfLines={1} style={type.small}>{item.artistName}</Text>
                </View>
                <Text style={styles.pickTag}>Pick</Text>
              </Pressable>
            )}
          />
        </View>
      )}

      {track ? <View style={{ flex: 1 }} /> : null}
      {error ? (
        <View style={styles.alertError}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
      <Button
        label={photo && track ? 'Share with friends' : photo ? 'Pick a song to post' : 'Add a photo to post'}
        onPress={share}
        disabled={!photo || !track}
        loading={posting}
        style={{ marginBottom: space(3) }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space(4) },
  header: { paddingTop: space(1) },
  photoCard: {
    flexDirection: 'row',
    gap: space(4),
    marginTop: space(5),
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space(3),
  },
  photoBox: {
    width: '40%',
    aspectRatio: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
    backgroundColor: colors.bg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderStrong,
  },
  photoDim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(11,11,12,0.45)',
  },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  photoActions: { flex: 1, gap: space(2) },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space(4),
    minHeight: 50,
    fontSize: 16,
  },
  inputFocused: { borderColor: colors.accent },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 60 },
  result: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(2), paddingHorizontal: space(2), borderRadius: radius.sm },
  resultArt: { width: 44, height: 44, borderRadius: radius.sm, backgroundColor: colors.surfaceHigh },
  resultTitle: { color: colors.text, fontSize: 15, fontWeight: '500' },
  pickTag: { color: colors.accent, fontSize: 13, fontWeight: '600' },
  alertError: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radius.sm,
    paddingHorizontal: space(3),
    paddingVertical: space(2),
    marginBottom: space(2),
  },
  errorText: { color: colors.danger, fontSize: 13 },
});
