import { File } from 'expo-file-system';
import { parseSubtitles } from './subtitles';
import { InsertFileEntry } from '@/db/features/files/files.services';

export async function validateSubtitleFile(file: InsertFileEntry) {
  // Document picker content URIs may have no extension; prefer the selected file's name.
  const filename =
    ('name' in file && file.name) || ('fileName' in file && file.fileName) || file.uri;
  if (!filename.toLowerCase().endsWith('.srt')) {
    throw new Error('Please choose an SRT subtitle file.');
  }

  const contents = await new File(file.uri).text();
  let cues;

  try {
    cues = parseSubtitles(contents);
  } catch {
    throw new Error('This subtitle file could not be parsed. Please choose a valid SRT file.');
  }

  if (
    cues.length === 0 ||
    cues.some(
      (cue) =>
        !Number.isFinite(cue.start) ||
        !Number.isFinite(cue.end) ||
        cue.start < 0 ||
        cue.end < cue.start ||
        !cue.text.trim()
    )
  ) {
    throw new Error('The subtitle file must contain text with valid start and end times.');
  }

  return cues;
}
