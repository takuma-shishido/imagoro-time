// 画面の部品。状態から作った値を受け取って描き、押されたら渡された関数を呼ぶだけ。
import type { AccentColor } from "@imagoro/core";
import { useState, type ReactNode } from "react";
import { Image, PlatformColor, Pressable, requireNativeComponent, StyleSheet, Text, View, type ViewStyle } from "react-native";

export const colors = {
  label: PlatformColor("labelColor"),
  secondary: PlatformColor("secondaryLabelColor"),
  tertiary: PlatformColor("tertiaryLabelColor"),
  separator: PlatformColor("separatorColor"),
  accent: PlatformColor("controlAccentColor"),
  hover: PlatformColor("quaternaryLabelColor"),
  red: PlatformColor("systemRedColor"),
  field: PlatformColor("textBackgroundColor"),
  selected: PlatformColor("selectedContentBackgroundColor"),
  selectedText: PlatformColor("alternateSelectedControlTextColor"),
};

/** 頭文字のアバターの色（Swift 版の accent の表と同じ順）。 */
const accent: Record<AccentColor, ReturnType<typeof PlatformColor>> = {
  systemBlue: PlatformColor("systemBlueColor"),
  systemPurple: PlatformColor("systemPurpleColor"),
  systemPink: PlatformColor("systemPinkColor"),
  systemOrange: PlatformColor("systemOrangeColor"),
  systemTeal: PlatformColor("systemTealColor"),
  systemGreen: PlatformColor("systemGreenColor"),
  systemIndigo: PlatformColor("systemIndigoColor"),
  systemRed: PlatformColor("systemRedColor"),
};

/** ImagoroSymbolView.swift の色の表の名前。 */
export type SymbolColor = "labelColor" | "secondaryLabelColor" | "tertiaryLabelColor" | "controlAccentColor" | "systemRedColor";

const NativeSymbol = requireNativeComponent<{ name: string; size: number; colorName: SymbolColor; style: ViewStyle }>("ImagoroSymbolView");

export function Symbol({ name, size = 13, color = "secondaryLabelColor" }: { name: string; size?: number; color?: SymbolColor }) {
  return <NativeSymbol name={name} size={size} colorName={color} style={{ width: size + 6, height: size + 6 }} />;
}

/** 丸いアバター。画像はファイルのパス、絵文字はそのまま、頭文字は色の丸。 */
export type AvatarSource =
  | { readonly kind: "image"; readonly path: string }
  | { readonly kind: "emoji"; readonly text: string }
  | { readonly kind: "initial"; readonly text: string; readonly color: AccentColor };

export function AvatarView({ avatar, side }: { avatar: AvatarSource; side: number }) {
  const round = { width: side, height: side, borderRadius: side / 2 };
  switch (avatar.kind) {
    case "image":
      return <Image source={{ uri: `file://${avatar.path}` }} style={round} resizeMode="cover" />;
    case "emoji":
      return (
        <View style={[round, styles.center]}>
          <Text style={{ fontSize: side * 0.78 }}>{avatar.text}</Text>
        </View>
      );
    case "initial":
      return (
        <View style={[round, styles.center, { backgroundColor: accent[avatar.color] }]}>
          <Text style={{ fontSize: side * 0.52, fontWeight: "600", color: "white" }}>{avatar.text}</Text>
        </View>
      );
  }
}

/** メニューの項目のような行（押せる・マウスが乗ると色が付く）。 */
export function MenuRow({ onPress, children, style, checked }: { onPress: () => void; children: ReactNode; style?: ViewStyle; checked?: boolean }) {
  const [hover, setHover] = useState(false);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={checked === undefined ? "button" : "checkbox"}
      accessibilityState={checked === undefined ? undefined : { checked }}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={[styles.menuRow, hover && { backgroundColor: colors.hover }, style]}
    >
      {children}
    </Pressable>
  );
}

/** 文字だけの行。`checked` を渡すとチェックの印を付ける。 */
export function MenuItem({ title, onPress, checked }: { title: string; onPress: () => void; checked?: boolean }) {
  return (
    <MenuRow onPress={onPress} {...(checked === undefined ? {} : { checked })}>
      <View style={styles.check}>{checked && <Symbol name="checkmark" size={11} color="labelColor" />}</View>
      <Text style={styles.menuText}>{title}</Text>
    </MenuRow>
  );
}

/** 押しボタン。`primary` は強調の色。 */
export function Button({ title, onPress, primary, destructive }: { title: string; onPress: () => void; primary?: boolean; destructive?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.button, primary && { backgroundColor: colors.accent }, pressed && { opacity: 0.7 }]}>
      <Text style={[styles.buttonText, primary && { color: "white" }, destructive && { color: colors.red }]}>{title}</Text>
    </Pressable>
  );
}

/** 記号だけの小さなボタン（並べ替え）。押せないときは薄く描いて押させない。 */
export function IconButton({ symbol, label, onPress, disabled }: { symbol: string; label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} tooltip={label} style={styles.iconButton}>
      <Symbol name={symbol} size={10} color={disabled ? "tertiaryLabelColor" : "secondaryLabelColor"} />
    </Pressable>
  );
}

export function Separator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  center: { alignItems: "center", justifyContent: "center" },
  menuRow: { flexDirection: "row", alignItems: "center", marginHorizontal: 6, paddingHorizontal: 8, borderRadius: 5, minHeight: 24 },
  check: { width: 18, alignItems: "flex-start" },
  menuText: { fontSize: 13, color: colors.label },
  button: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator },
  buttonText: { fontSize: 13, color: colors.label },
  iconButton: { width: 18, height: 14, alignItems: "center", justifyContent: "center" },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.separator, marginHorizontal: 14, marginVertical: 5 },
});
