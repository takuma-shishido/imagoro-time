// OS のアダプタ（docs/DETERMINISM.md「置き場」）。ネイティブが知らせる時計・時間帯・言語の変更とスリープからの復帰をイベントにして送る。
import { chooseLocale } from "@imagoro/core";
import { useEffect } from "react";
import { NativeEventEmitter } from "react-native";
import { useLiveApp } from "../runtime/live";
import { native } from "../runtime/native";

type TimeBody = { readonly zone: string };
type LocaleBody = { readonly preferredLanguages: readonly string[]; readonly deviceLocale: string };

/** 描くものは無い。根（App.tsx）に 1 つだけ置く。 */
export function SystemInputs(): null {
  const app = useLiveApp();
  useEffect(() => {
    const emitter = new NativeEventEmitter(native);
    const time = emitter.addListener("systemTimeChanged", (body: TimeBody) => app.systemTimeChanged(body.zone));
    const locale = emitter.addListener("localeChanged", (body: LocaleBody) => {
      // 時間帯の名前は言語で変わるので読み直してから送る。
      const { language } = chooseLocale(body.preferredLanguages, body.deviceLocale, app.runner.state.languageOverride);
      native.zones(language).then(
        (zones) => app.runner.send({ type: "localeChanged", preferredLanguages: body.preferredLanguages, deviceLocale: body.deviceLocale, zones }),
        (error: unknown) => console.error("時間帯の一覧を読めない", error),
      );
    });
    return () => {
      time.remove();
      locale.remove();
    };
  }, [app]);
  return null;
}
