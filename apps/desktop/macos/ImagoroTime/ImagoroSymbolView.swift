import AppKit
import React

/// SF Symbols を枠の真ん中に描く（dotoday の DotodaySymbolView と同じ作り）。色は下の表の名前（JS の SymbolColor と同じ）。
@objc(ImagoroSymbolView)
final class ImagoroSymbolView: NSView {
  private let imageView = NSImageView()

  @objc var name: NSString = "" { didSet { update() } }
  @objc var size: Double = 13 { didSet { update() } }
  @objc var colorName: NSString = "labelColor" { didSet { update() } }

  override init(frame: NSRect) {
    super.init(frame: frame)
    imageView.imageScaling = .scaleNone
    imageView.imageAlignment = .alignCenter
    // 記号の意味は包む側の accessibilityLabel で伝える（SF Symbols の既定の説明は読ませない）。
    imageView.setAccessibilityElement(false)
    addSubview(imageView)
  }

  required init?(coder: NSCoder) { fatalError("init(coder:) は使わない") }

  override var isFlipped: Bool { true }

  override func layout() {
    super.layout()
    imageView.frame = bounds
  }

  private func update() {
    let image = NSImage(systemSymbolName: name as String, accessibilityDescription: nil)?
      .withSymbolConfiguration(NSImage.SymbolConfiguration(pointSize: size, weight: .regular))
    image?.isTemplate = true
    imageView.image = image
    imageView.contentTintColor = Self.systemColors[colorName as String] ?? .labelColor
  }

  private static let systemColors: [String: NSColor] = [
    "labelColor": .labelColor,
    "secondaryLabelColor": .secondaryLabelColor,
    "tertiaryLabelColor": .tertiaryLabelColor,
    "controlAccentColor": .controlAccentColor,
    "systemRedColor": .systemRed,
  ]
}

@objc(ImagoroSymbolViewManager)
final class ImagoroSymbolViewManager: RCTViewManager {
  override static func requiresMainQueueSetup() -> Bool { true }
  override func view() -> NSView! { ImagoroSymbolView() }
}
