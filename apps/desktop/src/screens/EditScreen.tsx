// 人の追加・編集のページ（Swift 版の AddPersonPanel と同じ項目）。欄の中身・候補・確定はすべて状態にあり、ここは描いて送るだけ。
import { draftView, text, zoneLabel, type AppState, type Draft, type TextKey } from "@imagoro/core";
import { Pressable, StyleSheet, Text, TextInput, View, type DragEvent, type KeyEvent } from "react-native";
import { ZoneList } from "../adapters/ZoneList";
import { AvatarView, Button, colors, type AvatarSource } from "../components";
import { useDispatch } from "../runtime/live";
import { avatarSource } from "./ListScreen";

const rowHeight = 20;
const listHeight = rowHeight * 7;

export function EditScreen({ state, draft }: { state: AppState; draft: Draft }) {
  const dispatch = useDispatch();
  const view = draftView(state, draft);
  const t = (key: TextKey) => text(state.language, key);
  const avatar: AvatarSource = view.avatar.kind === "picked" ? { kind: "image", path: view.avatar.path } : avatarSource(view.avatar, state.iconsDir);

  const onDrop = (e: DragEvent) => {
    const file = e.nativeEvent.dataTransfer?.files[0];
    if (file) dispatch({ type: "iconPicked", path: file.uri });
  };
  const onZoneKey = (e: KeyEvent) => {
    if (e.nativeEvent.key === "ArrowUp") dispatch({ type: "zoneHighlightMoved", by: -1 });
    if (e.nativeEvent.key === "ArrowDown") dispatch({ type: "zoneHighlightMoved", by: 1 });
  };

  return (
    <View style={styles.root}>
      <Text style={styles.title}>{view.title}</Text>

      <View style={styles.iconRow}>
        <View draggedTypes={["fileUrl"]} onDrop={onDrop} style={styles.drop}>
          <AvatarView avatar={avatar} side={56} />
        </View>
        <View style={styles.iconSide}>
          <View style={styles.buttons}>
            <Button title={t("chooseImage")} onPress={() => dispatch({ type: "chooseIconRequested" })} />
            <Button title={t("clearImage")} onPress={() => dispatch({ type: "iconCleared" })} />
          </View>
          <Text style={styles.hint}>{t("dialogHint")}</Text>
        </View>
      </View>

      <Text style={styles.label}>{t("name")}</Text>
      <TextInput
        style={styles.field}
        value={draft.name}
        autoFocus
        onChangeText={(value) => dispatch({ type: "draftNameChanged", value })}
        onSubmitEditing={() => dispatch({ type: "draftSubmitted" })}
      />
      <Text style={styles.label}>{t("emoji")}</Text>
      <TextInput
        style={styles.field}
        value={draft.emoji}
        onChangeText={(value) => dispatch({ type: "draftEmojiChanged", value })}
        onSubmitEditing={() => dispatch({ type: "draftSubmitted" })}
      />
      <Text style={styles.label}>{t("timeZone")}</Text>
      <TextInput
        style={styles.field}
        value={draft.query}
        placeholder="tokyo"
        onChangeText={(query) => dispatch({ type: "zoneQueryChanged", query })}
        keyDownEvents={[{ key: "ArrowUp" }, { key: "ArrowDown" }]}
        onKeyDown={onZoneKey}
        // Enter で候補を確定したあと、続けて Enter で保存できるよう欄に残る（patches/react-native-macos@0.83.0.patch）。
        submitBehavior="submit"
        onSubmitEditing={() => dispatch({ type: "zoneEntered" })}
      />
      <View style={styles.list}>
        <ZoneList
          candidates={view.candidates}
          highlighted={view.highlighted}
          rowHeight={rowHeight}
          height={listHeight}
          renderRow={(zone, index) => {
            const on = index === view.highlighted;
            return (
              <Pressable accessibilityRole="button" onPress={() => dispatch({ type: "zonePicked", index })} style={[styles.zoneRow, on && { backgroundColor: colors.selected }]}>
                <Text style={[styles.zoneText, on && { color: colors.selectedText }]} numberOfLines={1}>
                  {zoneLabel(state, zone)}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>
      <Text style={styles.status} numberOfLines={1}>
        {view.status}
      </Text>
      {draft.invalid && (
        <Text style={styles.invalid}>
          {t("invalidInput")}: {t("invalidInputDetail")}
        </Text>
      )}

      <View style={styles.actions}>
        {draft.personId !== null && <Button title={t("remove")} destructive onPress={() => dispatch({ type: "removeRequested", id: draft.personId! })} />}
        <View style={{ flex: 1 }} />
        <Button title={t("cancel")} onPress={() => dispatch({ type: "draftCancelled" })} />
        <Button title={view.submitTitle} primary onPress={() => dispatch({ type: "draftSubmitted" })} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { padding: 14, gap: 4 },
  title: { fontSize: 13, fontWeight: "600", color: colors.label, marginBottom: 6 },
  iconRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 4 },
  drop: { width: 56, height: 56 },
  iconSide: { flex: 1, gap: 4 },
  buttons: { flexDirection: "row", gap: 6 },
  hint: { fontSize: 10, color: colors.secondary },
  label: { fontSize: 11, color: colors.secondary, marginTop: 4 },
  field: { fontSize: 13, color: colors.label, backgroundColor: colors.field, borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator, paddingHorizontal: 6, paddingVertical: 3 },
  list: { borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.separator, overflow: "hidden", marginTop: 4 },
  zoneRow: { height: rowHeight, justifyContent: "center", paddingHorizontal: 6 },
  zoneText: { fontSize: 12, fontFamily: "Menlo", color: colors.label },
  status: { fontSize: 11, color: colors.secondary, marginTop: 2 },
  invalid: { fontSize: 11, color: colors.red },
  actions: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 10 },
});
