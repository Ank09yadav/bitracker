import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';

import { ThemedText } from '@/components/themed-text';
import { LOCAL_AVATAR_PRESETS } from '@/constants/presets';

interface AvatarBadgeProps {
  avatar: string;
  name?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function AvatarBadge({ avatar, name = 'User', size = 44, style }: AvatarBadgeProps) {
  const preset = LOCAL_AVATAR_PRESETS.find((p) => p.id === avatar);
  const isImageUri =
    typeof avatar === 'string' &&
    (avatar.startsWith('file://') ||
      avatar.startsWith('content://') ||
      avatar.startsWith('data:') ||
      avatar.startsWith('http://') ||
      avatar.startsWith('https://'));

  if (preset) {
    return (
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: preset.bgColor + '22',
            borderColor: preset.bgColor + '55',
          },
          style,
        ]}
      >
        <ThemedText style={{ fontSize: size * 0.48, lineHeight: size * 0.6 }}>
          {preset.emoji}
        </ThemedText>
      </View>
    );
  }

  if (isImageUri) {
    return (
      <Image
        source={{ uri: avatar }}
        style={[
          styles.image,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
          style as any,
        ]}
      />
    );
  }

  const initial = (name.trim()[0] || 'B').toUpperCase();
  return (
    <View
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: '#6366f122',
          borderColor: '#6366f155',
        },
        style,
      ]}
    >
      <ThemedText style={{ fontSize: size * 0.42, fontWeight: '800', color: '#6366f1' }}>
        {initial}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
  },
  image: {
    borderWidth: 1.5,
    borderColor: '#e2e8f0',
  },
});
