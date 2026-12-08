import AppKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

/// メニューバーに常駐し、項目を押すとポップオーバーに React Native の画面（apps/desktop/src/App.tsx）を出す。
/// ここは OS の部品を置くだけにして、何を出すかは JS の状態から決める（docs/DETERMINISM.md）。
@main
final class AppDelegate: NSObject, NSApplicationDelegate {
  private let reactNativeDelegate = ReactNativeDelegate()
  private let factory: RCTReactNativeFactory
  private var statusItem: NSStatusItem?
  private let popover = NSPopover()

  override init() {
    factory = RCTReactNativeFactory(delegate: reactNativeDelegate)
    reactNativeDelegate.dependencyProvider = RCTAppDependencyProvider()
    super.init()
  }

  static func main() {
    let app = NSApplication.shared
    let delegate = AppDelegate()
    app.delegate = delegate
    app.setActivationPolicy(.accessory)
    app.run()
  }

  func applicationDidFinishLaunching(_ notification: Notification) {
    let size = NSSize(width: 360, height: 420)
    let rootView = factory.rootViewFactory.view(withModuleName: "ImagoroTime")
    rootView.frame = NSRect(origin: .zero, size: size)
    let controller = NSViewController()
    controller.view = rootView
    popover.contentViewController = controller
    popover.contentSize = size
    popover.behavior = .transient

    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    item.button?.title = "imagoro"
    item.button?.target = self
    item.button?.action = #selector(togglePopover(_:))
    statusItem = item
  }

  @objc private func togglePopover(_ sender: NSStatusBarButton) {
    if popover.isShown {
      popover.performClose(sender)
    } else {
      popover.show(relativeTo: sender.bounds, of: sender, preferredEdge: .minY)
      popover.contentViewController?.view.window?.makeKey()
    }
  }
}

final class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
