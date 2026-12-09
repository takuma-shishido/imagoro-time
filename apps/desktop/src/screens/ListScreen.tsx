// 一覧（メニューバーの項目を押したときの最初の画面）。Swift 版のドロップダウンのメニューと同じ並び。
import { displayKeys, personRows, selfRow, text, type Avatar, type PersonRow } from "@imagoro/core";
import { StyleSheet, Text, View } from "react-native";
import { AvatarView, colors, IconButton, MenuItem, MenuRow, Separator, Symbol, type AvatarSource } from "../components";
import { useApp, useDispatch } from "../runtime/live";

export function avatarSource(avatar: Avatar, iconsDir: string): AvatarSource {
  return avatar.kind === "image" ? { kind: "image", path: `${iconsDir}/${avatar.file}` } : avatar;
}

export function ListScreen() {
  const dispatch = useDispatch();
  // 行は状態から毎回作る値なので、状態を丸ごと読んでここで計算する（useSyncExternalStore には同じ値を返すものだけを渡す）。
  const state = useApp((s) => s);
  const { language, display, loginItem, iconsDir, peopleReadable: readable } = state;
  const rows = personRows(state);
  const me = selfRow(state);
  const t = (key: Parameters<typeof text>[1]) => text(language, key);

  return (
    <View style={styles.root}>
      <Text style={styles.self}>{me}</Text>
      <Separator />
      {rows.length === 0 && readable && <Text style={styles.empty}>{t("noPeople")}</Text>}
      {rows.map((row) => (
        <PersonCard
          key={row.id}
          row={row}
          avatar={avatarSource(row.avatar, iconsDir)}
          moveUp={t("moveUp")}
          moveDown={t("moveDown")}
          onEdit={() => dispatch({ type: "editRequested", id: row.id })}
          onMove={(by) => dispatch({ type: "personMoved", id: row.id, by })}
        />
      ))}
      {readable && <MenuItem title={t("addPerson")} onPress={() => dispatch({ type: "addRequested" })} />}
      <Separator />
      <Text style={styles.heading}>{t("menuBarDisplay")}</Text>
      {displayKeys.map((key) => (
        <MenuItem key={key} title={t(key)} checked={display[key]} onPress={() => dispatch({ type: "displayToggled", key })} />
      ))}
      <Separator />
      <MenuItem title={t("launchAtLogin")} checked={loginItem === "enabled"} onPress={() => dispatch({ type: "loginItemToggled" })} />
      <MenuItem title={t("openConfigFolder")} onPress={() => dispatch({ type: "openConfigRequested" })} />
      <Separator />
      <MenuItem title={t("quit")} onPress={() => dispatch({ type: "quitRequested" })} />
    </View>
  );
}

type CardProps = {
  readonly row: PersonRow;
  readonly avatar: AvatarSource;
  readonly moveUp: string;
  readonly moveDown: string;
  readonly onEdit: () => void;
  readonly onMove: (by: -1 | 1) => void;
};

/** 1 人分のカード（Swift 版の PersonRowView と同じ寸法）。押すと編集。 */
function PersonCard({ row, avatar, moveUp, moveDown, onEdit, onMove }: CardProps) {
  return (
    <MenuRow onPress={onEdit} style={styles.card}>
      <AvatarView avatar={avatar} side={36} />
      <View style={styles.names}>
        <Text style={styles.name} numberOfLines={1}>
          {row.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {row.sub}
        </Text>
      </View>
      <View style={styles.times}>
        <Text style={styles.time}>{row.time}</Text>
        <View style={styles.metaLine}>
          <View accessibilityLabel={row.phaseLabel} tooltip={row.phaseLabel}>
            <Symbol name={row.phaseSymbol} size={11} />
          </View>
          <Text style={styles.meta}>{row.meta}</Text>
        </View>
      </View>
      <View style={styles.order}>
        <IconButton symbol="chevron.up" label={moveUp} disabled={!row.canMoveUp} onPress={() => onMove(-1)} />
        <IconButton symbol="chevron.down" label={moveDown} disabled={!row.canMoveDown} onPress={() => onMove(1)} />
      </View>
    </MenuRow>
  );
}

const styles = StyleSheet.create({
  root: { paddingVertical: 6 },
  self: { fontSize: 11, color: colors.secondary, paddingHorizontal: 14, paddingVertical: 3 },
  empty: { fontSize: 13, color: colors.secondary, paddingHorizontal: 14, paddingVertical: 6 },
  heading: { fontSize: 11, fontWeight: "600", color: colors.secondary, paddingHorizontal: 14, paddingVertical: 3 },
  card: { height: 58, paddingLeft: 8, paddingRight: 4 },
  names: { flex: 1, marginLeft: 10, marginRight: 8 },
  name: { fontSize: 13, fontWeight: "600", color: colors.label },
  sub: { fontSize: 11, color: colors.secondary, marginTop: 1 },
  times: { alignItems: "flex-end" },
  time: { fontSize: 20, fontWeight: "500", fontVariant: ["tabular-nums"], color: colors.label },
  metaLine: { flexDirection: "row", alignItems: "center" },
  meta: { fontSize: 11, color: colors.secondary },
  order: { marginLeft: 6, justifyContent: "center" },
});
