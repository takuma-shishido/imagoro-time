// ネイティブのモジュール ImagoroNative（apps/desktop/macos/ImagoroTime/ImagoroNative.swift）の型。実行器とアダプタだけが使う。
import type { DisplayOptions, LoginItemStatus, StatusItemContent, ZoneInfo } from "@imagoro/core";
import { NativeModules } from "react-native";

/** launchInfo の結果（今の時刻と時間帯の一覧は別に読む）。 */
export type NativeLaunchInfo = {
  readonly zone: string;
  readonly preferredLanguages: readonly string[];
  readonly deviceLocale: string;
  readonly languageOverride: string | null;
  readonly peopleJson: string | null;
  readonly display: DisplayOptions;
  readonly loginItem: LoginItemStatus;
  readonly iconsDir: string;
};

export type ImagoroNativeModule = {
  launchInfo(): Promise<NativeLaunchInfo>;
  zones(language: string): Promise<ZoneInfo[]>;
  setStatusItem(content: StatusItemContent): Promise<void>;
  setPopoverHeight(height: number): void;
  savePeople(json: string): Promise<void>;
  saveDisplay(key: keyof DisplayOptions, value: boolean): Promise<void>;
  importIcon(source: string, file: string): Promise<void>;
  removeIcon(file: string): Promise<void>;
  chooseIcon(message: string): Promise<string | null>;
  setLoginItem(enabled: boolean): Promise<LoginItemStatus>;
  revealPeopleFile(): Promise<void>;
  quit(): void;
  // NativeEventEmitter に渡すときに要る。
  addListener(event: string): void;
  removeListeners(count: number): void;
};

const module = NativeModules.ImagoroNative as ImagoroNativeModule | undefined;
if (!module) throw new Error("ネイティブのモジュール ImagoroNative が無い（ImagoroNative.m）");
export const native: ImagoroNativeModule = module;
