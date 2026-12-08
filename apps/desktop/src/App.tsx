import { StyleSheet, Text, View } from "react-native";

/** メニューを開いたときに出す画面。HID-51・HID-55 で中身を作る。 */
export default function App() {
  return (
    <View style={styles.root}>
      <Text>imagoro-time（TypeScript 版）</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
});
