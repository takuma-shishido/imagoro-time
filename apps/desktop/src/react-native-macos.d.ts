// react-native-macos 0.83 の型定義に無い View の属性（Libraries/Components/View/ViewPropTypes.js と Fabric の
// HostPlatformViewProps.cpp にはある）。
import "react-native";

declare module "react-native-macos/Libraries/Components/View/ViewPropTypes" {
  interface ViewPropsMacOS {
    tooltip?: string | undefined;
  }
}
