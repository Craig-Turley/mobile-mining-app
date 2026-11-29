import { deleteFile, saveFile } from '@/lib/file-system';
import { deleteSubtitleQuery, deleteVideoQuery } from './files.queries';
import { createLocalId } from '@/utils/id';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { appDb } from '@/db/app/client';
import { subtitles, videos } from '@/db/app/schema';
import { eq } from 'drizzle-orm';
import { validateSubtitleFile } from '@/lib/subtitles/validate-subtitle-file';

export type InsertFileEntry = ImagePicker.ImagePickerAsset | DocumentPicker.DocumentPickerAsset;

type FileEntry = {
  id: number;
  name: string;
  relative_path: string;
};

export type VideoFileEntry = FileEntry & {
  subtitle_id: number;
};

export type SubtitleFileEntry = FileEntry;

// TODO: handle error case of db deletion but not file deletion
export async function deleteVideo(videoId: number) {
  const [video] = await deleteVideoQuery(videoId);
  if (!video) {
    return;
  }
  deleteFile(video.relativePath);

  const [subtitle] = await deleteSubtitleQuery(video.subtitledId);
  if (subtitle) {
    deleteFile(subtitle.relativePath);
  }
}

export async function deleteSubtitles(subtitleId: number) {
  const [subtitle] = await deleteSubtitleQuery(subtitleId);
  if (!subtitle) return;

  deleteFile(subtitle.relativePath);
}

export async function insertVideo(
  file: InsertFileEntry,
  subtitleFile: InsertFileEntry
): Promise<VideoFileEntry> {
  await validateSubtitleFile(subtitleFile);
  const id = createLocalId();
  const name = getFileName(file);
  const subtitleName = getFileName(subtitleFile);
  const subtitleId = createLocalId();
  const copiedPaths: string[] = [];

  try {
    const video = saveFile({ id, name, uri: file.uri }, 'videos', 'mp4');
    copiedPaths.push(video.localPath);
    const subtitle = saveFile(
      { id: subtitleId, name: subtitleName, uri: subtitleFile.uri },
      'subtitles',
      'srt'
    );
    copiedPaths.push(subtitle.localPath);

    appDb.transaction((tx) => {
      tx.insert(subtitles)
        .values({ id: subtitleId, name: subtitleName, relativePath: subtitle.localPath })
        .run();
      tx.insert(videos).values({ id, name, relativePath: video.localPath, subtitleId }).run();
    });

    return { id, name, relative_path: video.localPath, subtitle_id: subtitleId };
  } catch (error) {
    cleanupFiles(copiedPaths);
    throw error;
  }
}

export async function insertSubtitle(
  videoId: number,
  file: InsertFileEntry
): Promise<SubtitleFileEntry> {
  const id = createLocalId();
  const name = getFileName(file);
  await validateSubtitleFile(file);

  const result = saveFile(
    {
      id,
      name,
      uri: file.uri,
    },
    'subtitles',
    'srt'
  );

  let previousPath: string | undefined;
  try {
    previousPath = appDb.transaction((tx) => {
      const [video] = tx
        .select({ subtitleId: videos.subtitleId })
        .from(videos)
        .where(eq(videos.id, videoId))
        .all();

      if (!video) {
        throw new Error(`Video with id ${videoId} was not found`);
      }

      tx.insert(subtitles)
        .values({
          id,
          name,
          relativePath: result.localPath,
        })
        .run();

      tx.update(videos)
        .set({
          subtitleId: id,
        })
        .where(eq(videos.id, videoId))
        .run();

      const [previous] = tx
        .delete(subtitles)
        .where(eq(subtitles.id, video.subtitleId))
        .returning({ relativePath: subtitles.relativePath })
        .all();
      return previous?.relativePath;
    });
  } catch (error) {
    cleanupFiles([result.localPath]);
    throw error;
  }

  // Do not roll back a successful replacement if removing the old file fails.
  if (previousPath) cleanupFiles([previousPath]);
  return { id, name, relative_path: result.localPath };
}

function cleanupFiles(paths: string[]) {
  for (const path of paths) {
    try {
      deleteFile(path);
    } catch (error) {
      console.warn('Could not delete file', path, error);
    }
  }
}

function getFileName(file: InsertFileEntry): string {
  if ('name' in file && file.name) {
    return file.name;
  }

  if ('fileName' in file && file.fileName) {
    return file.fileName;
  }

  return file.uri.split('/').pop() ?? 'untitled';
}
