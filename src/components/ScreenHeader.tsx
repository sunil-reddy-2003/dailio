import React, { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useAuth } from "../features/user/context/AuthContext";
import { UserAvatar } from "../features/user/components/AuthFormFields";
import { hexToRgba } from "../theme/themes";
import { useTheme } from "../theme/useTheme";

interface ScreenHeaderProps {
  title: string;
  subtitle: string;
  right?: React.ReactNode;
}

function ScreenHeader({ title, subtitle, right }: ScreenHeaderProps) {
  const { user } = useAuth();
  const theme = useTheme();

  return (
    <View
      className="flex-row items-center justify-between px-5 pb-1.5 pt-3"
      style={{
        backgroundColor: "#FFFFFF",
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: hexToRgba(theme.slate, 0.2),
      }}
    >
      <View className="min-w-0 flex-1 flex-row items-center gap-3 pr-2">
        <View className="shrink-0">
          <UserAvatar
            fullName={user ? user.fullName : "Guest"}
            presetId="sage"
            avatarUri={user?.avatarUri}
            size={50}
          />
        </View>
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[23px] font-extrabold tracking-tight" style={{ color: theme.ink }}>
            {title}
          </Text>
          <Text numberOfLines={1} className="mt-0.5 text-[12px]" style={{ color: theme.muted }}>
            {subtitle}
          </Text>
        </View>
      </View>
      {right ? <View className="shrink-0 flex-row items-center gap-2">{right}</View> : null}
    </View>
  );
}

export default memo(ScreenHeader);
