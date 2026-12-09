import AppKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

/// メニューバーに常駐し、項目を押すとポップオーバーに React Native の画面（apps/desktop/src/App.tsx）を出す。
/// 何を出すかは JS の状態から決め、ここと ImagoroNative は OS の部品に当てるだけにする（docs/DETERMINISM.md）。
@main
final class AppDelegate: NSObject, NSApplicationDelegate {
  private let reactNativeDelegate = ReactNativeDelegate()
  private let factory: RCTReactNativeFactory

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
    StatusItemController.shared.start(rootView: factory.rootViewFactory.view(withModuleName: "ImagoroTime"))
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

/// メニューバーの項目とポップオーバー。中身（絵・ツールチップ・ポップオーバーの高さ）は JS から受け取る。
final class StatusItemController: NSObject {
  static let shared = StatusItemController()
  static let width: CGFloat = 360

  private var statusItem: NSStatusItem?
  private let popover = NSPopover()
  private var content: StatusItemContent?
  private var appearanceObservation: NSKeyValueObservation?

  func start(rootView: NSView) {
    let size = NSSize(width: Self.width, height: 200)
    rootView.frame = NSRect(origin: .zero, size: size)
    // RCTSurfaceHostingView は白を塗る。ポップオーバーの背景（ライト・ダーク）を見せる。
    guard let hosting = rootView as? RCTSurfaceHostingView else { fatalError("根のビューが RCTSurfaceHostingView でない: \(type(of: rootView))") }
    hosting.backgroundColor = .clear
    let controller = NSViewController()
    controller.view = rootView
    popover.contentViewController = controller
    popover.contentSize = size
    popover.behavior = .transient

    let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    item.button?.imagePosition = .imageOnly
    item.button?.target = self
    item.button?.action = #selector(togglePopover(_:))
    // 文字は labelColor で描くので、メニューバーの明暗が変わったら描き直す。
    appearanceObservation = item.button?.observe(\.effectiveAppearance) { [weak self] _, _ in
      DispatchQueue.main.async { self?.render() }
    }
    statusItem = item
  }

  func show(_ content: StatusItemContent) {
    self.content = content
    render()
  }

  func setPopoverHeight(_ height: CGFloat) {
    let size = NSSize(width: Self.width, height: max(1, ceil(height)))
    guard popover.contentSize != size else { return }
    popover.contentSize = size
  }

  /// パネルを出すあいだポップオーバーは閉じるので、終わったら開き直す。
  func reopenPopover() {
    guard let button = statusItem?.button, !popover.isShown else { return }
    open(relativeTo: button)
  }

  private func render() {
    guard let button = statusItem?.button, let content else { return }
    switch content {
    case let .symbol(name, tooltip):
      let image = NSImage(systemSymbolName: name, accessibilityDescription: "imagoro-time")
      image?.isTemplate = true
      button.image = image
      button.toolTip = tooltip
      button.setAccessibilityLabel(tooltip)
    case let .segments(segments, tooltip):
      button.image = StatusBarRenderer.render(segments, appearance: button.effectiveAppearance)
      button.toolTip = tooltip
      button.setAccessibilityLabel(tooltip)
    }
  }

  @objc private func togglePopover(_ sender: NSStatusBarButton) {
    if popover.isShown {
      popover.performClose(sender)
    } else {
      open(relativeTo: sender)
    }
  }

  private func open(relativeTo button: NSStatusBarButton) {
    NSApp.activate(ignoringOtherApps: true)
    popover.show(relativeTo: button.bounds, of: button, preferredEdge: .minY)
    popover.contentViewController?.view.window?.makeKey()
  }
}
