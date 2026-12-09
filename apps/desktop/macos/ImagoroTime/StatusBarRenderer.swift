import AppKit

/// JS（Packages/core の statusItemContent）から受け取るメニューバーの中身。
enum StatusItemContent {
  case symbol(name: String, tooltip: String)
  case segments([Segment], tooltip: String)

  struct Segment {
    let avatar: Avatar
    let runs: [(text: String, mono: Bool)]
  }

  enum Avatar {
    case image(URL)
    case emoji(String)
    case initial(String, NSColor)
  }

  enum ParseError: Error, CustomStringConvertible {
    case shape(String)
    var description: String {
      switch self { case let .shape(s): return "メニューバーの中身の形が違う: \(s)" }
    }
  }

  /// `{ kind: "symbol", symbol, tooltip }` か `{ kind: "segments", segments: [{ avatar, runs }], tooltip }`。
  init(json: [String: Any], iconsDir: URL) throws {
    guard let kind = json["kind"] as? String, let tooltip = json["tooltip"] as? String else { throw ParseError.shape("kind・tooltip") }
    switch kind {
    case "symbol":
      guard let name = json["symbol"] as? String else { throw ParseError.shape("symbol") }
      self = .symbol(name: name, tooltip: tooltip)
    case "segments":
      guard let raw = json["segments"] as? [[String: Any]] else { throw ParseError.shape("segments") }
      self = .segments(try raw.map { try Segment(json: $0, iconsDir: iconsDir) }, tooltip: tooltip)
    default:
      throw ParseError.shape("kind \(kind)")
    }
  }
}

extension StatusItemContent.Segment {
  init(json: [String: Any], iconsDir: URL) throws {
    guard let avatar = json["avatar"] as? [String: Any], let runs = json["runs"] as? [[String: Any]] else {
      throw StatusItemContent.ParseError.shape("avatar・runs")
    }
    self.avatar = try StatusItemContent.Avatar(json: avatar, iconsDir: iconsDir)
    self.runs = try runs.map { run in
      guard let text = run["text"] as? String, let style = run["style"] as? String else { throw StatusItemContent.ParseError.shape("run") }
      return (text, style == "mono")
    }
  }
}

extension StatusItemContent.Avatar {
  /// Packages/core の Avatar（`image`・`emoji`・`initial`）。色は macOS のシステムの色の名前。
  init(json: [String: Any], iconsDir: URL) throws {
    switch json["kind"] as? String {
    case "image":
      guard let file = json["file"] as? String else { throw StatusItemContent.ParseError.shape("avatar.file") }
      self = .image(iconsDir.appendingPathComponent(file))
    case "emoji":
      guard let text = json["text"] as? String else { throw StatusItemContent.ParseError.shape("avatar.text") }
      self = .emoji(text)
    case "initial":
      guard let text = json["text"] as? String, let name = json["color"] as? String, let color = Self.colors[name] else {
        throw StatusItemContent.ParseError.shape("avatar.initial")
      }
      self = .initial(text, color)
    default:
      throw StatusItemContent.ParseError.shape("avatar.kind")
    }
  }

  static let colors: [String: NSColor] = [
    "systemBlue": .systemBlue, "systemPurple": .systemPurple, "systemPink": .systemPink, "systemOrange": .systemOrange,
    "systemTeal": .systemTeal, "systemGreen": .systemGreen, "systemIndigo": .systemIndigo, "systemRed": .systemRed,
  ]

  /// 丸いアイコン（画像は丸く切り抜いて敷き詰める、絵文字はそのまま、頭文字は色の丸に白い字）。
  func draw(in rect: NSRect) {
    let path = NSBezierPath(ovalIn: rect)
    NSGraphicsContext.saveGraphicsState()
    defer { NSGraphicsContext.restoreGraphicsState() }
    switch self {
    case let .image(url):
      guard let img = NSImage(contentsOf: url) else { return }
      path.addClip()
      let s = max(rect.width / img.size.width, rect.height / img.size.height)
      let w = img.size.width * s, h = img.size.height * s
      img.draw(in: NSRect(x: rect.midX - w / 2, y: rect.midY - h / 2, width: w, height: h), from: .zero, operation: .sourceOver, fraction: 1)
    case let .emoji(text):
      Self.drawCentered(NSAttributedString(string: text, attributes: [.font: NSFont.systemFont(ofSize: rect.height * 0.78)]), in: rect)
    case let .initial(text, color):
      color.setFill()
      path.fill()
      let font = NSFont.systemFont(ofSize: rect.height * 0.52, weight: .semibold)
      Self.drawCentered(NSAttributedString(string: text, attributes: [.font: font, .foregroundColor: NSColor.white]), in: rect)
    }
  }

  private static func drawCentered(_ str: NSAttributedString, in rect: NSRect) {
    let sz = str.size()
    str.draw(at: NSPoint(x: rect.midX - sz.width / 2, y: rect.midY - sz.height / 2))
  }
}

/// メニューバーに載せる 1 枚絵（Swift 版の StatusBarRenderer と同じ寸法）。
enum StatusBarRenderer {
  static let height: CGFloat = 22
  static let iconSide: CGFloat = 16
  static let gap: CGFloat = 4
  static let groupGap: CGFloat = 12

  static func render(_ segments: [StatusItemContent.Segment], appearance: NSAppearance) -> NSImage {
    let mono = NSFont.monospacedDigitSystemFont(ofSize: 13, weight: .medium)
    let small = NSFont.systemFont(ofSize: 10, weight: .regular)
    let texts: [NSAttributedString] = segments.map { seg in
      let str = NSMutableAttributedString()
      for run in seg.runs {
        str.append(NSAttributedString(string: run.text, attributes: [.font: run.mono ? mono : small, .foregroundColor: NSColor.labelColor]))
      }
      return str
    }
    var width: CGFloat = 0
    for (i, t) in texts.enumerated() {
      width += iconSide + gap + ceil(t.size().width)
      if i < texts.count - 1 { width += groupGap }
    }
    let image = NSImage(size: NSSize(width: max(width, 1), height: height), flipped: false) { _ in
      appearance.performAsCurrentDrawingAppearance {
        var x: CGFloat = 0
        for (seg, text) in zip(segments, texts) {
          seg.avatar.draw(in: NSRect(x: x, y: (height - iconSide) / 2, width: iconSide, height: iconSide))
          x += iconSide + gap
          let sz = text.size()
          text.draw(at: NSPoint(x: x, y: (height - sz.height) / 2))
          x += ceil(sz.width) + groupGap
        }
      }
      return true
    }
    image.isTemplate = false
    return image
  }
}
