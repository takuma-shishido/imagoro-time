import AppKit
import React
import ServiceManagement
import UniformTypeIdentifiers

/// JS（apps/desktop/src/runtime・adapters）から呼ぶ OS の機能。判断はせず、頼まれたことをして結果を返すだけにする。
/// 保存先は Swift 版と同じ `~/Library/Application Support/imagoro-time/`（people.json・icons/）と UserDefaults。
@objc(ImagoroNative)
final class ImagoroNative: RCTEventEmitter {
  override static func requiresMainQueueSetup() -> Bool { true }
  override var methodQueue: DispatchQueue { .main }

  // MARK: 保存先

  private static var baseDir: URL {
    FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("imagoro-time", isDirectory: true)
  }
  private static var peopleURL: URL { baseDir.appendingPathComponent("people.json") }
  static var iconsDir: URL { baseDir.appendingPathComponent("icons", isDirectory: true) }

  private static func ensureDirs() throws {
    try FileManager.default.createDirectory(at: iconsDir, withIntermediateDirectories: true)
  }

  /// UserDefaults の表示の設定のキー（Swift 版と同じ）。
  private static let displayKeys = ["showName", "showDate", "showWeekday", "showSeconds"]

  // MARK: 起動時に読むもの

  @objc(launchInfo:rejecter:)
  func launchInfo(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    do {
      try Self.ensureDirs()
      let peopleJson: Any
      if FileManager.default.fileExists(atPath: Self.peopleURL.path) {
        peopleJson = try String(contentsOf: Self.peopleURL, encoding: .utf8)
      } else {
        peopleJson = NSNull()
      }
      let defaults = UserDefaults.standard
      var display: [String: Bool] = [:]
      for key in Self.displayKeys { display[key] = defaults.object(forKey: key) as? Bool ?? false }
      resolve([
        "zone": TimeZone.current.identifier,
        "preferredLanguages": Locale.preferredLanguages,
        "deviceLocale": Locale.current.identifier(.bcp47),
        "languageOverride": ProcessInfo.processInfo.environment["IMAGORO_LANG"] ?? NSNull(),
        "peopleJson": peopleJson,
        "display": display,
        "loginItem": Self.loginItemStatus(),
        "iconsDir": Self.iconsDir.path,
      ])
    } catch {
      reject("launch", error.localizedDescription, error)
    }
  }

  /// 時間帯の一覧。名前は `language` で書く。
  @objc(zones:resolver:rejecter:)
  func zones(_ language: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    let locale = Locale(identifier: language)
    resolve(TimeZone.knownTimeZoneIdentifiers.compactMap { id -> [String: String]? in
      guard let tz = TimeZone(identifier: id) else { return nil }
      return ["id": id, "abbreviation": tz.abbreviation() ?? "", "genericName": tz.localizedName(for: .generic, locale: locale) ?? ""]
    })
  }

  // MARK: メニューバー

  @objc(setStatusItem:resolver:rejecter:)
  func setStatusItem(_ content: NSDictionary, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    do {
      guard let json = content as? [String: Any] else { throw StatusItemContent.ParseError.shape("dictionary") }
      StatusItemController.shared.show(try StatusItemContent(json: json, iconsDir: Self.iconsDir))
      resolve(nil)
    } catch {
      reject("statusItem", String(describing: error), error)
    }
  }

  @objc(setPopoverHeight:)
  func setPopoverHeight(_ height: Double) {
    StatusItemController.shared.setPopoverHeight(CGFloat(height))
  }

  // MARK: 効果

  @objc(savePeople:resolver:rejecter:)
  func savePeople(_ json: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    do {
      try Self.ensureDirs()
      try Data(json.utf8).write(to: Self.peopleURL, options: .atomic)
      resolve(nil)
    } catch {
      reject("savePeople", error.localizedDescription, error)
    }
  }

  @objc(saveDisplay:value:resolver:rejecter:)
  func saveDisplay(_ key: String, value: Bool, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    guard Self.displayKeys.contains(key) else { return reject("saveDisplay", "知らないキー \(key)", nil) }
    UserDefaults.standard.set(value, forKey: key)
    resolve(nil)
  }

  /// `source` の画像を 128px の正方形（中央を切り抜く）の PNG にして `icons/<file>` に書く。
  @objc(importIcon:file:resolver:rejecter:)
  func importIcon(_ source: String, file: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    guard let image = NSImage(contentsOfFile: source), image.size.width > 0, image.size.height > 0 else {
      return reject("importIcon", "画像として読めない: \(source)", nil)
    }
    let side: CGFloat = 128
    guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(side), pixelsHigh: Int(side), bitsPerSample: 8, samplesPerPixel: 4,
                                     hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else {
      return reject("importIcon", "画像を作れない", nil)
    }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    let s = max(side / image.size.width, side / image.size.height)
    let w = image.size.width * s, h = image.size.height * s
    image.draw(in: NSRect(x: (side - w) / 2, y: (side - h) / 2, width: w, height: h), from: .zero, operation: .copy, fraction: 1)
    NSGraphicsContext.restoreGraphicsState()
    do {
      guard let png = rep.representation(using: .png, properties: [:]) else { throw CocoaError(.fileWriteUnknown) }
      try Self.ensureDirs()
      try png.write(to: Self.iconsDir.appendingPathComponent(file), options: .atomic)
      resolve(nil)
    } catch {
      reject("importIcon", error.localizedDescription, error)
    }
  }

  @objc(removeIcon:resolver:rejecter:)
  func removeIcon(_ file: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    let url = Self.iconsDir.appendingPathComponent(file)
    do {
      if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
      resolve(nil)
    } catch {
      reject("removeIcon", error.localizedDescription, error)
    }
  }

  /// 画像を選ぶパネル。選んだファイルのパス、取り消したら null。パネルのあいだ閉じたポップオーバーは開き直す。
  @objc(chooseIcon:resolver:rejecter:)
  func chooseIcon(_ message: String, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    let panel = NSOpenPanel()
    panel.allowedContentTypes = [.image]
    panel.allowsMultipleSelection = false
    panel.message = message
    NSApp.activate(ignoringOtherApps: true)
    let picked = panel.runModal() == .OK ? panel.url?.path : nil
    StatusItemController.shared.reopenPopover()
    resolve(picked ?? NSNull())
  }

  /// 登録していないアプリは `.notRegistered` でなく `.notFound` を返すことがあるので、どちらも未登録として扱う。
  private static func loginItemStatus() -> String {
    switch SMAppService.mainApp.status {
    case .enabled: return "enabled"
    case .notRegistered, .notFound: return "disabled"
    case .requiresApproval: return "requiresApproval"
    @unknown default: fatalError("SMAppService.Status の知らない値 \(SMAppService.mainApp.status.rawValue)")
    }
  }

  @objc(setLoginItem:resolver:rejecter:)
  func setLoginItem(_ enabled: Bool, resolver resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    do {
      if enabled { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
      resolve(Self.loginItemStatus())
    } catch {
      reject("setLoginItem", error.localizedDescription, error)
    }
  }

  /// Finder で people.json を選んで開く（まだ無ければフォルダを開く）。
  @objc(revealPeopleFile:rejecter:)
  func revealPeopleFile(_ resolve: RCTPromiseResolveBlock, rejecter reject: RCTPromiseRejectBlock) {
    do {
      try Self.ensureDirs()
      if FileManager.default.fileExists(atPath: Self.peopleURL.path) {
        NSWorkspace.shared.activateFileViewerSelecting([Self.peopleURL])
      } else {
        NSWorkspace.shared.open(Self.baseDir)
      }
      resolve(nil)
    } catch {
      reject("revealPeopleFile", error.localizedDescription, error)
    }
  }

  @objc func quit() {
    NSApp.terminate(nil)
  }

  // MARK: OS からの入力（JS の adapters がイベントにする）

  override func supportedEvents() -> [String] { ["systemTimeChanged", "localeChanged"] }

  private var observers: [(NotificationCenter, NSObjectProtocol)] = []

  override func startObserving() {
    let time: (Notification) -> Void = { [weak self] _ in
      NSTimeZone.resetSystemTimeZone()
      self?.sendEvent(withName: "systemTimeChanged", body: ["zone": TimeZone.current.identifier])
    }
    let locale: (Notification) -> Void = { [weak self] _ in
      self?.sendEvent(withName: "localeChanged", body: ["preferredLanguages": Locale.preferredLanguages, "deviceLocale": Locale.current.identifier(.bcp47)])
    }
    let center = NotificationCenter.default
    let workspace = NSWorkspace.shared.notificationCenter
    observers = [
      (center, center.addObserver(forName: .NSSystemClockDidChange, object: nil, queue: .main, using: time)),
      (center, center.addObserver(forName: .NSSystemTimeZoneDidChange, object: nil, queue: .main, using: time)),
      (workspace, workspace.addObserver(forName: NSWorkspace.didWakeNotification, object: nil, queue: .main, using: time)),
      (center, center.addObserver(forName: NSLocale.currentLocaleDidChangeNotification, object: nil, queue: .main, using: locale)),
    ]
  }

  override func stopObserving() {
    for (center, token) in observers { center.removeObserver(token) }
    observers = []
  }
}
