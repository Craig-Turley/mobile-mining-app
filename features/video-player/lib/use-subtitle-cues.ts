import { useEffect, useState } from 'react';
import { videoByIdQuery, subtitleByIdQuery } from '@/db/features/files/files.queries';
import { openFile } from '@/lib/file-system';
import { parseSubtitles, parseYoutubeSubtitles, SubtitleCue } from '@/lib/subtitles';
import { YoutubeCaptions } from '@/lib/youtube-webview';
import { MediaSource } from './player-sources';

type ParseSubtitleCuesResult = {
  loading: boolean;
  error: string | null;
  data: SubtitleCue[];
};

const EMPTY_CUES: SubtitleCue[] = [];
const LOADING_RESULT: ParseSubtitleCuesResult = {
  loading: true,
  error: null,
  data: EMPTY_CUES,
};

export function useParseSubtitlesCues(source: MediaSource): ParseSubtitleCuesResult {
  const { type, videoId } = source;
  const captions = source.type === 'youtube' ? source.captions : null;
  const sourceKey = JSON.stringify([type, videoId, captions]);
  const [state, setState] = useState<{
    sourceKey: string;
    result: ParseSubtitleCuesResult;
  }>(() => ({ sourceKey, result: LOADING_RESULT }));

  // Clear a previous source's result before children render, including A → B → A changes.
  if (state.sourceKey !== sourceKey) {
    setState({ sourceKey, result: LOADING_RESULT });
  }

  useEffect(() => {
    let cancelled = false;

    async function load(): Promise<SubtitleCue[]> {
      switch (type) {
        case 'youtube': {
          const payload = JSON.parse(captions!) as YoutubeCaptions | null;

          if (
            payload?.videoId !== videoId ||
            !Array.isArray(payload.captions) ||
            !payload.captions.every(
              (caption) =>
                caption != null &&
                typeof caption.text === 'string' &&
                Number.isFinite(caption.startMs) &&
                Number.isFinite(caption.durationMs)
            )
          ) {
            throw new Error('Invalid captions for this video.');
          }

          return parseYoutubeSubtitles(payload.captions);
        }

        case 'local': {
          const [video] = await videoByIdQuery(Number(videoId));

          if (!video) {
            throw new Error('Video not found.');
          }

          const [subtitle] = await subtitleByIdQuery(video.subtitle_id);

          if (!subtitle) {
            throw new Error('Subtitle file not found.');
          }

          const contents = await openFile(subtitle.relative_path);
          return parseSubtitles(contents);
        }
      }
    }

    void load()
      .then((cues) => {
        if (cancelled) return;

        setState({
          sourceKey,
          result: {
            loading: false,
            error: null,
            data: [...cues].sort((a, b) => a.start - b.start),
          },
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        setState({
          sourceKey,
          result: {
            loading: false,
            error: error instanceof Error ? error.message : 'Unable to load subtitles.',
            data: EMPTY_CUES,
          },
        });
      });

    return () => {
      cancelled = true;
    };
  }, [type, videoId, captions, sourceKey]);

  return state.sourceKey === sourceKey ? state.result : LOADING_RESULT;
}
