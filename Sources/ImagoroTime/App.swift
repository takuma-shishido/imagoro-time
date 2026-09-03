import AppKit
import ServiceManagement

@main
struct ImagoroTimeApp {
    static func main() {
        let app = NSApplication.shared
        let delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.accessory) // Dock に出さずメニューバーだけに常駐
        app.run()
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private var statusItem: NSStatusItem!
    private var timer: Timer?
    private var people: [Person] = PeopleStore.load()
    private var lastRendered = ""

    func applicationDidFinishLaunching(_ notification: Notification) {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
        statusItem.menu = NSMenu()
        statusItem.menu?.delegate = self
        statusItem.button?.imagePosition = .imageOnly

        refresh()
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in self?.refresh() }
        timer?.tolerance = 0.2

        NotificationCenter.default.addObserver(self, selector: #selector(refresh),
                                               name: .NSSystemClockDidChange, object: nil)
        DistributedNotificationCenter.default().addObserver(
            self, selector: #selector(forceRefresh),
            name: Notification.Name("AppleInterfaceThemeChangedNotification"), object: nil)

        if let dump = ProcessInfo.processInfo.environment["IMAGORO_DUMP"] {
            DebugDump.write(to: dump, people: people)
        }
    }

    // MARK: 表示

    @objc private func forceRefresh() { lastRendered = ""; refresh() }

    @objc private func refresh() {
        let now = Date()
        guard let button = statusItem.button else { return }
        if people.isEmpty {
            button.image = NSImage(systemSymbolName: "clock.badge.questionmark", accessibilityDescription: "imagoro-time")
            button.toolTip = L10n.t(.emptyTooltip)
            return
        }
        // 見た目に変化が無ければ描き直さない
        let key = StatusBarRenderer.segments(people, now: now).map { $0.text.string }.joined(separator: "|")
        if key != lastRendered {
            button.image = StatusBarRenderer.render(people, now: now)
            lastRendered = key
        }
        button.toolTip = people.map { p in
            let s = Snapshot.make(for: p.timeZoneID, now: now)
            return "\(p.name): \(s.time) \(s.date) (\(s.weekday)) \(s.offsetText)"
        }.joined(separator: "\n")
    }

    // MARK: メニュー (開くたびに組み直す)

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let now = Date()

        if people.isEmpty {
            let item = NSMenuItem(title: L10n.t(.noPeople), action: nil, keyEquivalent: "")
            item.isEnabled = false
            menu.addItem(item)
        }

        for (idx, p) in people.enumerated() {
            let s = Snapshot.make(for: p.timeZoneID, now: now)
            let item = NSMenuItem(title: p.name, action: nil, keyEquivalent: "")
            item.view = PersonRowView(person: p, snapshot: s)
            item.submenu = personSubmenu(index: idx, person: p)
            menu.addItem(item)
        }

        menu.addItem(.separator())
        let me = NSMenuItem(title: L10n.t(.me), action: nil, keyEquivalent: "")
        me.view = SelfRowView(snapshot: Snapshot.make(for: TimeZone.current.identifier, now: now))
        me.isEnabled = false
        menu.addItem(me)

        menu.addItem(.separator())
        let add = NSMenuItem(title: L10n.t(.addPerson), action: #selector(addPerson), keyEquivalent: "n")
        add.target = self
        add.image = NSImage(systemSymbolName: "person.badge.plus", accessibilityDescription: nil)
        menu.addItem(add)

        let display = NSMenuItem(title: L10n.t(.menuBarDisplay), action: nil, keyEquivalent: "")
        display.image = NSImage(systemSymbolName: "slider.horizontal.3", accessibilityDescription: nil)
        display.submenu = displaySubmenu()
        menu.addItem(display)

        let login = NSMenuItem(title: L10n.t(.launchAtLogin), action: #selector(toggleLaunchAtLogin), keyEquivalent: "")
        login.target = self
        login.state = SMAppService.mainApp.status == .enabled ? .on : .off
        login.isEnabled = Bundle.main.bundleIdentifier != nil
        menu.addItem(login)

        let open = NSMenuItem(title: L10n.t(.openConfigFolder), action: #selector(openConfig), keyEquivalent: "")
        open.target = self
        menu.addItem(open)

        menu.addItem(.separator())
        menu.addItem(withTitle: L10n.t(.quit), action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
    }

    private func personSubmenu(index idx: Int, person p: Person) -> NSMenu {
        let sub = NSMenu()
        let tzItem = NSMenuItem(title: p.timeZoneID, action: nil, keyEquivalent: "")
        tzItem.isEnabled = false
        sub.addItem(tzItem)
        sub.addItem(.separator())
        func add(_ title: String, _ sel: Selector, enabled: Bool = true, symbol: String? = nil) {
            let i = NSMenuItem(title: title, action: sel, keyEquivalent: "")
            i.target = self; i.tag = idx; i.isEnabled = enabled
            if let s = symbol { i.image = NSImage(systemSymbolName: s, accessibilityDescription: nil) }
            sub.addItem(i)
        }
        add(L10n.t(.edit), #selector(editPerson(_:)), symbol: "pencil")
        add(L10n.t(.moveUp), #selector(moveUp(_:)), enabled: idx > 0, symbol: "arrow.up")
        add(L10n.t(.moveDown), #selector(moveDown(_:)), enabled: idx < people.count - 1, symbol: "arrow.down")
        sub.addItem(.separator())
        add(L10n.t(.remove), #selector(removePerson(_:)), symbol: "trash")
        return sub
    }

    private func displaySubmenu() -> NSMenu {
        let sub = NSMenu()
        func toggle(_ title: String, _ sel: Selector, on: Bool) {
            let i = NSMenuItem(title: title, action: sel, keyEquivalent: "")
            i.target = self
            i.state = on ? .on : .off
            sub.addItem(i)
        }
        toggle(L10n.t(.showName), #selector(toggleName), on: DisplayOptions.showName)
        toggle(L10n.t(.showDate), #selector(toggleDate), on: DisplayOptions.showDate)
        toggle(L10n.t(.showWeekday), #selector(toggleWeekday), on: DisplayOptions.showWeekday)
        toggle(L10n.t(.showSeconds), #selector(toggleSeconds), on: DisplayOptions.showSeconds)
        return sub
    }

    // MARK: アクション

    @objc private func addPerson() {
        guard let p = AddPersonPanel.run() else { return }
        people.append(p)
        persist()
    }

    @objc private func editPerson(_ sender: NSMenuItem) {
        guard people.indices.contains(sender.tag),
              let p = AddPersonPanel.run(editing: people[sender.tag]) else { return }
        people[sender.tag] = p
        persist()
    }

    @objc private func removePerson(_ sender: NSMenuItem) {
        guard people.indices.contains(sender.tag) else { return }
        PeopleStore.removeIcon(people[sender.tag].iconFile)
        people.remove(at: sender.tag)
        persist()
    }

    @objc private func moveUp(_ sender: NSMenuItem) {
        let i = sender.tag
        guard i > 0, people.indices.contains(i) else { return }
        people.swapAt(i, i - 1)
        persist()
    }

    @objc private func moveDown(_ sender: NSMenuItem) {
        let i = sender.tag
        guard people.indices.contains(i), i < people.count - 1 else { return }
        people.swapAt(i, i + 1)
        persist()
    }

    @objc private func toggleName() { DisplayOptions.showName.toggle(); forceRefresh() }
    @objc private func toggleDate() { DisplayOptions.showDate.toggle(); forceRefresh() }
    @objc private func toggleWeekday() { DisplayOptions.showWeekday.toggle(); forceRefresh() }
    @objc private func toggleSeconds() { DisplayOptions.showSeconds.toggle(); forceRefresh() }

    @objc private func toggleLaunchAtLogin() {
        do {
            if SMAppService.mainApp.status == .enabled {
                try SMAppService.mainApp.unregister()
            } else {
                try SMAppService.mainApp.register()
            }
        } catch {
            NSAlert(error: error).runModal()
        }
    }

    @objc private func openConfig() {
        PeopleStore.save(people)
        NSWorkspace.shared.activateFileViewerSelecting([PeopleStore.fileURL])
    }

    private func persist() {
        PeopleStore.save(people)
        forceRefresh()
    }
}

/// 開発用: メニューバー画像とドロップダウンの見た目を PNG に書き出す (IMAGORO_DUMP=dir)。
enum DebugDump {
    private static var debugWindow: NSWindow?
    static func write(to dir: String, people: [Person]) {
        let now = Date()
        let url = URL(fileURLWithPath: dir)
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)

        // 1) メニューバー部分 (ダークなメニューバー風の背景に載せる)
        let bar = StatusBarRenderer.render(people, now: now)
        let framed = NSImage(size: NSSize(width: bar.size.width + 24, height: 24), flipped: false) { rect in
            NSColor(white: 0.12, alpha: 1).setFill(); rect.fill()
            bar.draw(at: NSPoint(x: 12, y: 1), from: .zero, operation: .sourceOver, fraction: 1)
            return true
        }
        save(framed, scale: 2, to: url.appendingPathComponent("menubar.png"))

        // 2) ドロップダウンの行を縦に並べた擬似メニュー
        let rows: [NSView] = people.map { PersonRowView(person: $0, snapshot: Snapshot.make(for: $0.timeZoneID, now: now)) }
            + [SelfRowView(snapshot: Snapshot.make(for: TimeZone.current.identifier, now: now))]
        let total = rows.reduce(CGFloat(16)) { $0 + $1.frame.height }
        // 実際のメニューは他項目の幅で広がるので、少し広い幅で行が伸びることを確かめる
        let menuWidth: CGFloat = 400
        let container = NSView(frame: NSRect(x: 0, y: 0, width: menuWidth, height: total))
        container.wantsLayer = true
        container.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        var y = total - 8
        for r in rows {
            y -= r.frame.height
            r.frame = NSRect(x: 0, y: y, width: menuWidth, height: r.frame.height)
            container.addSubview(r)
        }
        container.layoutSubtreeIfNeeded()
        if let rep = container.bitmapImageRepForCachingDisplay(in: container.bounds) {
            container.cacheDisplay(in: container.bounds, to: rep)
            let img = NSImage(size: container.bounds.size); img.addRepresentation(rep)
            save(img, scale: 2, to: url.appendingPathComponent("menu.png"))
        }
        // 3) 追加ダイアログのフォーム ("tokyo" で絞り込み中)。cacheDisplay や画面外ウインドウでは table の行が
        //    描かれないので、画面内に小さく出して `screencapture -l <window id>` で撮る。
        let form = AddPersonPanel.debugForm(query: "tokyo")
        let win = NSWindow(contentRect: NSRect(x: 60, y: 60, width: form.frame.width + 40, height: form.frame.height + 40),
                           styleMask: [.titled], backing: .buffered, defer: false)
        win.isReleasedWhenClosed = false
        form.frame.origin = NSPoint(x: 20, y: 20)
        win.contentView?.addSubview(form)
        win.orderFront(nil)
        debugWindow = win
        NSLog("imagoro: dialog window id=%d", win.windowNumber)
        NSLog("imagoro: dumped to %@", dir)
    }

    private static func save(_ image: NSImage, scale: CGFloat, to url: URL) {
        let px = NSSize(width: image.size.width * scale, height: image.size.height * scale)
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(px.width), pixelsHigh: Int(px.height),
                                         bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
                                         colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0) else { return }
        rep.size = image.size
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        image.draw(in: NSRect(origin: .zero, size: image.size))
        NSGraphicsContext.restoreGraphicsState()
        try? rep.representation(using: .png, properties: [:])?.write(to: url)
    }
}
