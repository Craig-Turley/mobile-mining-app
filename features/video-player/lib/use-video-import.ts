import { useRef, useState } from 'react';
import { DocumentPickerAsset } from 'expo-document-picker';
import { getFile } from '@/lib/file-system';
import { insertVideo, InsertFileEntry } from '@/db/features/files/files.services';

export function useVideoImport(onClose: () => void) {
  const [video, setVideo] = useState<InsertFileEntry | null>(null);
  const [subtitle, setSubtitle] = useState<DocumentPickerAsset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);

  const close = () => {
    if (!busyRef.current) onClose();
  };

  const pick = async (kind: 'file' | 'photos' | 'subtitle') => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);

    try {
      const file = await getFile({
        src: kind === 'photos' ? 'photos' : 'file',
        // SRT MIME types differ between providers; validate its extension on import.
        type: kind === 'subtitle' ? undefined : 'video/*',
      });
      if (!file) return;

      if (kind === 'subtitle' && 'name' in file) {
        setSubtitle(file);
      } else if (kind !== 'subtitle') {
        setVideo(file);
      }
    } catch {
      setError('Could not open the file picker. Please check permissions and try again.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const submit = async () => {
    if (!video || !subtitle || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setSaving(true);
    setError(null);

    try {
      await insertVideo(video, subtitle);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not import your video. Try again.');
      return;
    } finally {
      busyRef.current = false;
      setBusy(false);
      setSaving(false);
    }

    onClose();
  };

  return {
    videoName: video ? ('name' in video ? video.name : video.fileName) || 'Selected video' : null,
    subtitleName: subtitle?.name ?? null,
    error,
    busy,
    saving,
    canImport: !busy && video !== null && subtitle !== null,
    close,
    pick,
    submit,
  };
}
