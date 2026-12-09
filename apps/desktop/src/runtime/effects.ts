// 効果の受け手。update が返した効果をネイティブに頼み、結果（と失敗）をイベントにして送り返す。判断は書かない。
import type { AppEffect, AppEvent } from "@imagoro/core";
import { native } from "./native";

/** 効果 1 つを動かす。ネイティブの呼び出しは非同期なので、結果は `send` で後から送る（同期の結果は無い）。 */
export function effectHandler(send: (event: AppEvent) => void): (effect: AppEffect) => readonly AppEvent[] {
  const fail = (effect: AppEffect) => (error: unknown) =>
    send({ type: "effectFailed", effect, message: error instanceof Error ? error.message : String(error) });

  return (effect) => {
    switch (effect.type) {
      case "savePeople":
        native.savePeople(effect.json).catch(fail(effect));
        break;
      case "saveDisplay":
        native.saveDisplay(effect.key, effect.value).catch(fail(effect));
        break;
      case "importIcon":
        native.importIcon(effect.source, effect.file).catch(fail(effect));
        break;
      case "removeIcon":
        native.removeIcon(effect.file).catch(fail(effect));
        break;
      case "chooseIcon":
        native.chooseIcon(effect.message).then((path) => {
          if (path !== null) send({ type: "iconPicked", path });
        }, fail(effect));
        break;
      case "setLoginItem":
        native.setLoginItem(effect.enabled).then((status) => send({ type: "loginItemChanged", status }), fail(effect));
        break;
      case "revealPeopleFile":
        native.revealPeopleFile().catch(fail(effect));
        break;
      case "quit":
        native.quit();
        break;
    }
    return [];
  };
}
