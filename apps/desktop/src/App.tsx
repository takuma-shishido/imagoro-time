import { text } from "@imagoro/core";
import { Pressable, StyleSheet, Text } from "react-native";
import { PopoverSize } from "./adapters/PopoverSize";
import { SystemInputs } from "./adapters/SystemInputs";
import { colors, Symbol } from "./components";
import { LiveRoot, useApp, useDispatch } from "./runtime/live";
import { EditScreen } from "./screens/EditScreen";
import { ListScreen } from "./screens/ListScreen";

/** メニューバーの項目を押したときにポップオーバーに出す画面。 */
export default function App() {
  return (
    <LiveRoot>
      <SystemInputs />
      <PopoverSize>
        <NoticeBar />
        <Screen />
      </PopoverSize>
    </LiveRoot>
  );
}

function Screen() {
  const state = useApp((s) => s);
  return state.screen.kind === "edit" ? <EditScreen state={state} draft={state.screen.draft} /> : <ListScreen />;
}

/** 失敗などの知らせ。押すと消す（people.json が読めないときは消えない）。 */
function NoticeBar() {
  const dispatch = useDispatch();
  const notice = useApp((s) => s.notice);
  const language = useApp((s) => s.language);
  if (!notice) return null;
  return (
    <Pressable accessibilityRole="button" style={styles.notice} onPress={() => dispatch({ type: "noticeDismissed" })}>
      <Symbol name="exclamationmark.triangle" size={12} color="systemRedColor" />
      <Text style={styles.noticeText}>
        {text(language, notice.key)}
        {notice.detail !== null && `\n${notice.detail}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: "row", gap: 6, margin: 8, marginBottom: 0, padding: 8, borderRadius: 6, backgroundColor: colors.hover },
  noticeText: { flex: 1, fontSize: 11, color: colors.label },
});
