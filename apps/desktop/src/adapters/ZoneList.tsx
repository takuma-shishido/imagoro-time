// UI のアダプタ。時間帯の候補の一覧を描き、状態の `highlighted`（↑↓ で選んでいる行）が見えるようにスクロールする。
import { useEffect, useRef, type ReactElement } from "react";
import { FlatList } from "react-native";

type Props = {
  readonly candidates: readonly string[];
  readonly highlighted: number;
  readonly rowHeight: number;
  readonly height: number;
  readonly renderRow: (zone: string, index: number) => ReactElement;
};

export function ZoneList({ candidates, highlighted, rowHeight, height, renderRow }: Props) {
  const list = useRef<FlatList<string>>(null);
  // 選んでいる行を真ん中に置く（端では一覧の範囲の中で止める）。
  useEffect(() => {
    const max = Math.max(0, candidates.length * rowHeight - height);
    const offset = Math.min(max, Math.max(0, highlighted * rowHeight - (height - rowHeight) / 2));
    list.current?.scrollToOffset({ offset, animated: false });
  }, [highlighted, candidates, rowHeight, height]);
  return (
    <FlatList
      ref={list}
      style={{ height }}
      data={candidates}
      keyExtractor={(zone) => zone}
      getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
      renderItem={({ item, index }) => renderRow(item, index)}
      initialNumToRender={Math.ceil(height / rowHeight) + 2}
      keyboardShouldPersistTaps="always"
    />
  );
}
