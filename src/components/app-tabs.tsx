import { Tabs } from 'expo-router';
import React from 'react';
import { Platform, StyleSheet, View, type ColorValue } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Colors, Radius } from '@/constants/theme';
import { useActiveColorScheme } from '@/hooks/use-theme';

function TabBarIcon({
  name,
  focusedName,
  color,
  focused,
  pillBg,
}: {
  name: keyof typeof Ionicons.glyphMap;
  focusedName: keyof typeof Ionicons.glyphMap;
  color: ColorValue;
  focused: boolean;
  pillBg: string;
}) {
  return (
    <View style={[styles.iconPill, focused && { backgroundColor: pillBg }]}>
      <Ionicons
        name={focused ? focusedName : name}
        color={typeof color === 'string' ? color : undefined}
        size={20}
      />
    </View>
  );
}

export default function AppTabs() {
  const scheme = useActiveColorScheme();
  const colors = Colors[scheme];
  const pillBg = scheme === 'dark' ? colors.subtle : colors.subtle;

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.textPrimary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: Platform.select({ ios: 82, android: 68 }),
          paddingTop: 6,
          paddingBottom: Platform.select({ ios: 24, android: 10 }),
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Today',
          tabBarAccessibilityLabel: 'Today dashboard',
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name="sunny-outline"
              focusedName="sunny"
              color={color}
              focused={focused}
              pillBg={pillBg}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="habits"
        options={{
          title: 'Habits',
          tabBarAccessibilityLabel: 'Habits library',
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name="layers-outline"
              focusedName="layers"
              color={color}
              focused={focused}
              pillBg={pillBg}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="focus"
        options={{
          title: 'Focus',
          tabBarAccessibilityLabel: 'Focus and digital detox',
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name="timer-outline"
              focusedName="timer"
              color={color}
              focused={focused}
              pillBg={pillBg}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Stats',
          tabBarAccessibilityLabel: 'Stats and insights',
          tabBarIcon: ({ color, focused }) => (
            <TabBarIcon
              name="stats-chart-outline"
              focusedName="stats-chart"
              color={color}
              focused={focused}
              pillBg={pillBg}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          href: null, // Opened via Today header avatar per design.md
        }}
      />
      <Tabs.Screen
        name="habit/[id]"
        options={{
          href: null, // Detail route hidden from bottom tab bar
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
