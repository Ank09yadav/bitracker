import { Platform } from 'react-native';

function getFileSystem(): any | null {
  if (Platform.OS === 'web') return null;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('expo-file-system/legacy');
  } catch {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      return require('expo-file-system');
    } catch {
      return null;
    }
  }
}

/**
 * Opens the device photo gallery (image library only, no camera) and persists
 * the chosen image locally inside app storage so it survives cache clears offline.
 */
export async function pickProfileImageFromGallery(
  previousAvatar?: string
): Promise<string | null> {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ImagePicker = require('expo-image-picker');

  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      throw new Error('Gallery permission is needed to choose a profile picture.');
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
    base64: Platform.OS === 'web',
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];

  if (Platform.OS === 'web') {
    if (asset.base64) {
      const mime = asset.mimeType || 'image/jpeg';
      return `data:${mime};base64,${asset.base64}`;
    }
    return asset.uri;
  }

  const FS = getFileSystem();
  if (!FS || !FS.documentDirectory) {
    return asset.uri;
  }

  // Clean up previous locally copied profile avatar if present
  if (
    previousAvatar &&
    previousAvatar.startsWith(FS.documentDirectory) &&
    previousAvatar.includes('profile-avatar-')
  ) {
    await FS.deleteAsync(previousAvatar, { idempotent: true }).catch(() => {});
  }

  const rawExt = asset.uri.split('.').pop()?.split('?')[0]?.toLowerCase();
  const ext = rawExt && ['jpg', 'jpeg', 'png', 'webp', 'heic'].includes(rawExt) ? rawExt : 'jpg';
  const destUri = `${FS.documentDirectory}profile-avatar-${Date.now()}.${ext}`;

  await FS.copyAsync({
    from: asset.uri,
    to: destUri,
  });

  return destUri;
}
