import AppKit
import UniformTypeIdentifiers

/// 人を追加・編集するダイアログ。
/// - 画像アイコンはドラッグ&ドロップ / ペースト / ファイル選択
/// - タイムゾーンは部分一致 (大文字小文字無視、"tokyo" → Asia/Tokyo) で候補を絞り込む
final class AddPersonPanel: NSObject, NSTextFieldDelegate, NSTableViewDataSource, NSTableViewDelegate {
    private var draft: Person
    private let isNew: Bool
    private var pickedImage: NSImage?
    private var clearIcon = false

    private let preview = NSImageView()
    private let nameField = NSTextField()
    private let emojiField = NSTextField()
    private let tzField = NSTextField()
    private let tzTable = NSTableView()
    private let tzStatus = NSTextField(labelWithString: "")

    private static let allZones: [String] = TimeZone.knownTimeZoneIdentifiers.sorted()
    private var candidates: [String] = allZones
    /// 確定済みのタイムゾーン ID (候補から選んだ or 完全一致したもの)
    private var selectedZone: String?

    private init(editing: Person?) {
        isNew = editing == nil
        draft = editing ?? Person(name: "", timeZoneID: "")
        selectedZone = editing?.timeZoneID
        super.init()
    }

    static func run(editing: Person? = nil) -> Person? {
        AddPersonPanel(editing: editing).show()
    }

    // MARK: 実行

    private func show() -> Person? {
        let alert = NSAlert()
        alert.messageText = isNew ? L10n.t(.addPerson) : L10n.t(.editPerson, draft.name)
        alert.informativeText = L10n.t(.dialogHint)
        alert.addButton(withTitle: isNew ? L10n.t(.addButton) : L10n.t(.saveButton))
        alert.addButton(withTitle: L10n.t(.cancel))
        alert.accessoryView = buildForm()
        alert.window.initialFirstResponder = nameField

        NSApp.activate(ignoringOtherApps: true)
        guard alert.runModal() == .alertFirstButtonReturn else { return nil }

        let name = nameField.stringValue.trimmingCharacters(in: .whitespaces)
        // 未確定でも候補が 1 つ以上あれば先頭を採用する (「tokyo」+ Enter で通るように)
        let tzID = selectedZone ?? candidates.first ?? ""
        guard !name.isEmpty, TimeZone(identifier: tzID) != nil else {
            let err = NSAlert()
            err.alertStyle = .warning
            err.messageText = L10n.t(.invalidInput)
            err.informativeText = L10n.t(.invalidInputDetail)
            err.runModal()
            return nil
        }

        draft.name = name
        draft.timeZoneID = tzID
        draft.emoji = emojiField.stringValue
        if clearIcon {
            PeopleStore.removeIcon(draft.iconFile)
            draft.iconFile = nil
        }
        if let img = pickedImage {
            PeopleStore.removeIcon(draft.iconFile)
            draft.iconFile = PeopleStore.storeIcon(img, for: draft.id)
        }
        return draft
    }

    /// 開発用 (IMAGORO_DUMP): フォームを組み立て、query で絞り込んだ状態のビューを返す。
    static func debugForm(query: String) -> NSView {
        let panel = AddPersonPanel(editing: Person(name: "Alice", timeZoneID: "Europe/London", emoji: "🇬🇧"))
        let v = panel.buildForm()
        panel.tzField.stringValue = query
        panel.filterZones(query)
        return v
    }

    // MARK: フォーム

    private func buildForm() -> NSView {
        let root = NSView(frame: NSRect(x: 0, y: 0, width: 440, height: 250))

        // --- 左: アイコン ---
        preview.imageScaling = .scaleProportionallyUpOrDown
        preview.wantsLayer = true
        preview.layer?.cornerRadius = 40
        preview.layer?.masksToBounds = true
        preview.layer?.backgroundColor = NSColor.quaternaryLabelColor.cgColor
        preview.isEditable = true            // ドラッグ&ドロップ / ペースト受け付け
        preview.target = self
        preview.action = #selector(previewChanged)
        preview.image = draft.iconImage ?? Avatar.image(draft.name.isEmpty ? placeholderPerson : draft, side: 80)

        let choose = NSButton(title: L10n.t(.chooseImage), target: self, action: #selector(chooseFile))
        let clear = NSButton(title: L10n.t(.clearImage), target: self, action: #selector(clearImage))
        for b in [choose, clear] { b.bezelStyle = .rounded; b.controlSize = .small
            b.font = .systemFont(ofSize: NSFont.smallSystemFontSize) }

        let left = NSStackView(views: [preview, choose, clear])
        left.orientation = .vertical
        left.alignment = .centerX
        left.spacing = 6

        // --- 右: フィールド ---
        nameField.placeholderString = L10n.t(.name)
        nameField.stringValue = draft.name
        nameField.delegate = self

        emojiField.placeholderString = "🇬🇧"
        emojiField.stringValue = draft.emoji
        emojiField.delegate = self

        tzField.placeholderString = "Asia/Tokyo, London, New York…"
        tzField.stringValue = draft.timeZoneID
        tzField.delegate = self

        let col = NSTableColumn(identifier: .init("tz"))
        col.width = 320
        tzTable.addTableColumn(col)
        tzTable.columnAutoresizingStyle = .lastColumnOnlyAutoresizingStyle
        tzTable.autoresizingMask = [.width, .height]
        tzTable.frame = NSRect(x: 0, y: 0, width: 320, height: 110)
        tzTable.headerView = nil
        tzTable.rowHeight = 20
        tzTable.intercellSpacing = NSSize(width: 0, height: 2)
        tzTable.style = .plain
        tzTable.dataSource = self
        tzTable.delegate = self
        tzTable.target = self
        tzTable.action = #selector(tableClicked)
        tzTable.doubleAction = #selector(tableClicked)
        let scroll = NSScrollView()
        scroll.documentView = tzTable
        scroll.hasVerticalScroller = true
        scroll.borderType = .bezelBorder
        scroll.drawsBackground = true

        tzStatus.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        tzStatus.textColor = .secondaryLabelColor
        tzStatus.lineBreakMode = .byTruncatingTail

        func row(_ title: String, _ field: NSView) -> NSStackView {
            let l = NSTextField(labelWithString: title)
            l.alignment = .right
            l.textColor = .secondaryLabelColor
            l.widthAnchor.constraint(equalToConstant: 88).isActive = true
            let s = NSStackView(views: [l, field])
            s.spacing = 8
            s.alignment = .firstBaseline
            return s
        }
        let emojiRow = row(L10n.t(.emoji), emojiField)
        emojiField.widthAnchor.constraint(equalToConstant: 72).isActive = true
        emojiRow.addView(NSView(), in: .trailing) // 余白

        let right = NSStackView(views: [
            row(L10n.t(.name), nameField),
            emojiRow,
            row(L10n.t(.timeZone), tzField),
            scroll,
            tzStatus,
        ])
        right.orientation = .vertical
        right.alignment = .leading
        right.spacing = 8
        scroll.heightAnchor.constraint(equalToConstant: 110).isActive = true
        scroll.widthAnchor.constraint(equalTo: right.widthAnchor).isActive = true
        tzStatus.leadingAnchor.constraint(equalTo: right.leadingAnchor).isActive = true
        tzStatus.widthAnchor.constraint(equalTo: right.widthAnchor).isActive = true

        let all = NSStackView(views: [left, right])
        all.orientation = .horizontal
        all.alignment = .top
        all.spacing = 16
        all.translatesAutoresizingMaskIntoConstraints = false
        root.addSubview(all)
        NSLayoutConstraint.activate([
            all.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            all.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            all.topAnchor.constraint(equalTo: root.topAnchor),
            all.bottomAnchor.constraint(lessThanOrEqualTo: root.bottomAnchor),
            preview.widthAnchor.constraint(equalToConstant: 80),
            preview.heightAnchor.constraint(equalToConstant: 80),
            left.widthAnchor.constraint(equalToConstant: 96),
            choose.widthAnchor.constraint(equalTo: left.widthAnchor),
            clear.widthAnchor.constraint(equalTo: left.widthAnchor),
        ])

        filterZones(tzField.stringValue)
        return root
    }

    private var placeholderPerson: Person { Person(name: "?", timeZoneID: "") }

    // MARK: タイムゾーン候補

    private static func normalized(_ s: String) -> String {
        s.lowercased().replacingOccurrences(of: "_", with: " ")
    }

    private func filterZones(_ query: String) {
        let q = Self.normalized(query.trimmingCharacters(in: .whitespaces))
        if q.isEmpty {
            candidates = Self.allZones
        } else {
            let words = q.split(separator: " ").map(String.init)
            candidates = Self.allZones.filter { id in
                let n = Self.normalized(id)
                let abbr = TimeZone(identifier: id)?.abbreviation()?.lowercased() ?? ""
                return words.allSatisfy { n.contains($0) || abbr == $0 }
            }
            // 都市名の先頭一致を優先 (tokyo → Asia/Tokyo が上に来る)
            candidates.sort { a, b in
                let ca = Self.normalized(a).split(separator: "/").last.map { $0.hasPrefix(q) } ?? false
                let cb = Self.normalized(b).split(separator: "/").last.map { $0.hasPrefix(q) } ?? false
                return ca != cb ? ca : a < b
            }
        }
        // 完全一致なら確定扱い
        if let exact = Self.allZones.first(where: { Self.normalized($0) == q }) {
            selectedZone = exact
        } else if !(selectedZone.map { Self.normalized($0) == q } ?? false) {
            selectedZone = nil
        }
        tzTable.reloadData()
        if let sel = selectedZone, let i = candidates.firstIndex(of: sel) {
            tzTable.selectRowIndexes(IndexSet(integer: i), byExtendingSelection: false)
            tzTable.scrollRowToVisible(i)
        } else if !candidates.isEmpty {
            tzTable.scrollRowToVisible(0)
        }
        updateStatus()
    }

    private func updateStatus() {
        let zone = selectedZone ?? candidates.first
        guard let z = zone, let tz = TimeZone(identifier: z) else {
            tzStatus.stringValue = ""
            return
        }
        let f = DateFormatter()
        f.timeZone = tz
        f.locale = L10n.locale
        f.dateStyle = .none
        f.timeStyle = .short
        let gmt = tz.secondsFromGMT()
        let sign = gmt >= 0 ? "+" : "−"
        let hh = abs(gmt) / 3600, mm = abs(gmt) % 3600 / 60
        let name = tz.localizedName(for: .generic, locale: L10n.locale) ?? ""
        tzStatus.stringValue = "\(z)  ·  GMT\(sign)\(String(format: "%02d:%02d", hh, mm))  ·  \(f.string(from: Date()))  ·  \(name)"
    }

    private func pick(row: Int) {
        guard candidates.indices.contains(row) else { return }
        selectedZone = candidates[row]
        tzField.stringValue = candidates[row]
        tzTable.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: false)
        updateStatus()
    }

    @objc private func tableClicked() {
        pick(row: tzTable.clickedRow >= 0 ? tzTable.clickedRow : tzTable.selectedRow)
    }

    // NSTableViewDataSource / Delegate
    func numberOfRows(in tableView: NSTableView) -> Int { candidates.count }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        let id = NSUserInterfaceItemIdentifier("cell")
        let cell = (tableView.makeView(withIdentifier: id, owner: nil) as? NSTableCellView) ?? {
            let c = NSTableCellView()
            c.identifier = id
            let t = NSTextField(labelWithString: "")
            t.font = .monospacedDigitSystemFont(ofSize: 12, weight: .regular)
            t.lineBreakMode = .byTruncatingMiddle
            t.translatesAutoresizingMaskIntoConstraints = false
            c.addSubview(t)
            c.textField = t
            NSLayoutConstraint.activate([
                t.leadingAnchor.constraint(equalTo: c.leadingAnchor, constant: 6),
                t.trailingAnchor.constraint(equalTo: c.trailingAnchor, constant: -6),
                t.centerYAnchor.constraint(equalTo: c.centerYAnchor),
            ])
            return c
        }()
        let z = candidates[row]
        let gmt = TimeZone(identifier: z)?.secondsFromGMT() ?? 0
        let sign = gmt >= 0 ? "+" : "−"
        let off = String(format: "%@%02d:%02d", sign, abs(gmt) / 3600, abs(gmt) % 3600 / 60)
        cell.textField?.stringValue = "\(z.replacingOccurrences(of: "_", with: " "))   (GMT\(off))"
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) {
        // キーボード操作 (↑↓) での選択も反映
        let r = tzTable.selectedRow
        if r >= 0 && candidates.indices.contains(r) && selectedZone != candidates[r] {
            selectedZone = candidates[r]
            updateStatus()
        }
    }

    // NSTextFieldDelegate
    func controlTextDidChange(_ obj: Notification) {
        guard let field = obj.object as? NSTextField else { return }
        if field === tzField {
            filterZones(tzField.stringValue)
        } else {
            refreshPreview()
        }
    }

    /// タイムゾーン欄で ↑↓ は候補の移動、Enter は候補の確定 (ダイアログは閉じない)。
    func control(_ control: NSControl, textView: NSTextView, doCommandBy sel: Selector) -> Bool {
        guard control === tzField else { return false }
        switch sel {
        case #selector(NSResponder.moveDown(_:)):
            let next = min(tzTable.selectedRow + 1, candidates.count - 1)
            if next >= 0 { tzTable.selectRowIndexes(IndexSet(integer: next), byExtendingSelection: false); tzTable.scrollRowToVisible(next) }
            return true
        case #selector(NSResponder.moveUp(_:)):
            let prev = max(tzTable.selectedRow - 1, 0)
            if !candidates.isEmpty { tzTable.selectRowIndexes(IndexSet(integer: prev), byExtendingSelection: false); tzTable.scrollRowToVisible(prev) }
            return true
        case #selector(NSResponder.insertNewline(_:)):
            if selectedZone == nil || tzField.stringValue != selectedZone {
                pick(row: tzTable.selectedRow >= 0 ? tzTable.selectedRow : 0)
                return true
            }
            return false // 既に確定済みなら通常どおり Enter でダイアログ決定
        default:
            return false
        }
    }

    // MARK: アイコン

    private func refreshPreview() {
        if let img = pickedImage { preview.image = img; return }
        var p = draft
        p.emoji = emojiField.stringValue
        p.name = nameField.stringValue.isEmpty ? "?" : nameField.stringValue
        if clearIcon { p.iconFile = nil }
        preview.image = p.iconImage ?? Avatar.image(p, side: 80)
    }

    @objc private func previewChanged() {
        if let img = preview.image {
            pickedImage = img
            clearIcon = false
        }
    }

    @objc private func chooseFile() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.image]
        panel.allowsMultipleSelection = false
        panel.message = L10n.t(.chooseImageMessage)
        guard panel.runModal() == .OK, let url = panel.url, let img = NSImage(contentsOf: url) else { return }
        pickedImage = img
        clearIcon = false
        refreshPreview()
    }

    @objc private func clearImage() {
        pickedImage = nil
        clearIcon = true
        refreshPreview()
    }
}
