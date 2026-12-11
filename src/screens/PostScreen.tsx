import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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
import { colors, space, type } from '../theme';

export function PostScreen({ userId, onPosted }: { userId: string; onPosted: () => void }) {
  const insets = useSafeAreaInsets();
  const { stop } = useAudio();
  const [photo, setPhoto] = useState<string | null>(null);
  const [track, setTrack] = useState<Track | null>(null);
  const [query, setQuery] = useState('');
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
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: true, aspect: [3, 4] };
    const res = fromCamera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (!res.canceled && res.assets[0]) setPhoto(res.assets[0].uri);
  }

  async function share() {
    if (!photo || !track?.previewUrl) return;
    setPosting(true);
    setError(null);
    stop();
    try {
      // Shrink to ~1080 wide JPEG: a few hundred KB instead of several MB.
      const rendered = await ImageManipulator.manipulate(photo).resize({ width: 1080 }).renderAsync();
      const saved = await rendered.saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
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
    <View style={[styles.screen, { paddingTop: insets.top + space(3) }]}>
      <Text style={type.title}>Today</Text>
      <Text style={[type.small, { marginTop: space(1) }]}>One photo and one song. You need both to post.</Text>

      <View style={styles.photoRow}>
        {photo ? (
          <Pressable onPress={() => pick(false)} style={styles.photoBox} accessibilityLabel="Change photo">
            <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
          </Pressable>
        ) : (
          <View style={[styles.photoBox, styles.photoEmpty]}>
            <Text style={type.small}>No photo yet</Text>
          </View>
        )}
        <View style={{ flex: 1, gap: space(2) }}>
          <Button label="Take photo" onPress={() => pick(true)} variant="secondary" />
          <Button label="From gallery" onPress={() => pick(false)} variant="secondary" />
        </View>
      </View>

      {track ? (
        <View style={{ marginTop: space(5), gap: space(2) }}>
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
            placeholder="Search for today's song"
            placeholderTextColor={colors.textDim}
            style={styles.input}
            returnKeyType="search"
            autoCorrect={false}
          />
          {searching ? <ActivityIndicator color={colors.textDim} style={{ marginTop: space(4) }} /> : null}
          <FlatList
            data={results}
            keyExtractor={(t) => String(t.trackId)}
            keyboardShouldPersistTaps="handled"
            style={{ marginTop: space(2) }}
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
              </Pressable>
            )}
          />
        </View>
      )}

      {track ? <View style={{ flex: 1 }} /> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        label={photo && track ? 'Share with friends' : photo ? 'Pick a song to post' : 'Add a photo to post'}
        onPress={share}
        disabled={!photo || !track}
        loading={posting}
        style={{ marginBottom: space(3) }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: space(4) },
  photoRow: { flexDirection: 'row', gap: space(4), marginTop: space(5), alignItems: 'center' },
  photoBox: { width: '38%', aspectRatio: 3 / 4, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    borderRadius: 14,
    paddingHorizontal: space(4),
    minHeight: 48,
    fontSize: 16,
  },
  result: { flexDirection: 'row', alignItems: 'center', gap: space(3), padding: space(2), borderRadius: 12 },
  resultArt: { width: 44, height: 44, borderRadius: 6, backgroundColor: colors.surface },
  resultTitle: { color: colors.text, fontSize: 15, fontWeight: '500' },
  error: { color: colors.danger, marginBottom: space(3), fontSize: 14 },
});
