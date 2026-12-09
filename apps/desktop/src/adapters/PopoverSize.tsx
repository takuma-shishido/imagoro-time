// UI のアダプタ。中身の高さをポップオーバーの高さに当てる（幅は 360 で固定）。
import type { ReactNode } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { native } from "../runtime/native";

export function PopoverSize({ children }: { children: ReactNode }) {
  const onLayout = (e: LayoutChangeEvent) => native.setPopoverHeight(e.nativeEvent.layout.height);
  return <View onLayout={onLayout}>{children}</View>;
}
