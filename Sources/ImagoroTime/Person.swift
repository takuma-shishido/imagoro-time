import AppKit

/// 表示対象の一人分の設定。
struct Person: Codable, Identifiable, Equatable {
    var id: UUID = UUID()
    var name: String
    var timeZoneID: String
    /// 絵文字マーク (国旗など)。画像アイコンが無い時に使う。
    var emoji: String = ""
    /// `icons/` 以下に保存した画像ファイル名。任意の画像をアイコンにできる。
    var iconFile: String? = nil

    var timeZone: TimeZone { TimeZone(identifier: timeZoneID) ?? .current }

    var iconImage: NSImage? {
        guard let f = iconFile else { return nil }
        return NSImage(contentsOf: PeopleStore.iconsDir.appendingPathComponent(f))
    }

    /// 画像が無い時のテキストマーク: 絵文字 → 名前の頭文字
    var textMark: String {
        let e = emoji.trimmingCharacters(in: .whitespaces)
        return e.isEmpty ? String(name.prefix(1)).uppercased() : e
    }

    /// 頭文字アバターの背景色。名前から決定的に決める。
    var accentColor: NSColor {
        let palette: [NSColor] = [.systemBlue, .systemPurple, .systemPink, .systemOrange,
                                  .systemTeal, .systemGreen, .systemIndigo, .systemRed]
        let h = name.unicodeScalars.reduce(7) { ($0 &* 31 &+ Int($1.value)) & 0x7fffffff }
        return palette[h % palette.count]
    }
}

/// メニューバーに何を出すか。
struct DisplayOptions {
    private static let d = UserDefaults.standard
    static var showName: Bool {
        get { d.object(forKey: "showName") as? Bool ?? false }
        set { d.set(newValue, forKey: "showName") }
    }
    static var showDate: Bool {
        get { d.bool(forKey: "showDate") }
        set { d.set(newValue, forKey: "showDate") }
    }
    static var showWeekday: Bool {
        get { d.bool(forKey: "showWeekday") }
        set { d.set(newValue, forKey: "showWeekday") }
    }
    static var showSeconds: Bool {
        get { d.bool(forKey: "showSeconds") }
        set { d.set(newValue, forKey: "showSeconds") }
    }
}

/// `~/Library/Application Support/imagoro-time/` に保存する。
enum PeopleStore {
    static var dir: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let dir = base.appendingPathComponent("imagoro-time", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }
    static var fileURL: URL { dir.appendingPathComponent("people.json") }
    static var iconsDir: URL {
        let d = dir.appendingPathComponent("icons", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    static func load() -> [Person] {
        guard let data = try? Data(contentsOf: fileURL),
              let people = try? JSONDecoder().decode([Person].self, from: data) else { return [] }
        return people
    }

    static func save(_ people: [Person]) {
        let enc = JSONEncoder()
        enc.outputFormatting = [.prettyPrinted, .sortedKeys]
        if let data = try? enc.encode(people) {
            try? data.write(to: fileURL, options: .atomic)
        }
    }

    /// 画像を 128px の PNG に縮小して icons/ に保存し、ファイル名を返す。
    static func storeIcon(_ image: NSImage, for id: UUID) -> String? {
        let name = "\(id.uuidString).png"
        let side: CGFloat = 128
        let out = NSImage(size: NSSize(width: side, height: side), flipped: false) { rect in
            image.draw(in: rect, from: .zero, operation: .copy, fraction: 1)
            return true
        }
        guard let tiff = out.tiffRepresentation,
              let rep = NSBitmapImageRep(data: tiff),
              let png = rep.representation(using: .png, properties: [:]) else { return nil }
        try? png.write(to: iconsDir.appendingPathComponent(name), options: .atomic)
        return name
    }

    static func removeIcon(_ file: String?) {
        guard let f = file else { return }
        try? FileManager.default.removeItem(at: iconsDir.appendingPathComponent(f))
    }
}

/// 相手の現在時刻に関する派生情報。
struct Snapshot {
    let time: String        // "09:14" / "09:14:05"
    let date: String        // "9/4"
    let weekday: String     // "木"
    let dayOffset: Int      // 自分の暦日との差
    let offsetHours: Double // 自分との時差 (時)
    let hour: Int

    var phase: (symbol: String, label: String) {
        switch hour {
        case 0..<5:   return ("moon.zzz.fill", L10n.t(.phaseLateNight))
        case 5..<8:   return ("sunrise.fill", L10n.t(.phaseEarlyMorning))
        case 8..<12:  return ("sun.max.fill", L10n.t(.phaseMorning))
        case 12..<17: return ("sun.max.fill", L10n.t(.phaseAfternoon))
        case 17..<20: return ("sunset.fill", L10n.t(.phaseEvening))
        case 20..<23: return ("moon.stars.fill", L10n.t(.phaseNight))
        default:      return ("moon.zzz.fill", L10n.t(.phaseLateNight))
        }
    }

    var offsetText: String {
        if offsetHours == 0 { return "±0h" }
        let sign = offsetHours > 0 ? "+" : "−"
        let a = Swift.abs(offsetHours)
        return a == a.rounded() ? "\(sign)\(Int(a))h" : "\(sign)\(a)h"
    }

    var dayText: String? {
        switch dayOffset {
        case 1...:  return L10n.t(.nextDay)
        case ..<0:  return L10n.t(.prevDay)
        default:    return nil
        }
    }

    static func make(for tzID: String, now: Date = Date(), locale: Locale = L10n.locale) -> Snapshot {
        let tz = TimeZone(identifier: tzID) ?? .current
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = tz

        let tf = DateFormatter()
        tf.timeZone = tz
        tf.locale = Locale(identifier: "en_US_POSIX")
        tf.dateFormat = DisplayOptions.showSeconds ? "HH:mm:ss" : "HH:mm"

        let df = DateFormatter()
        df.timeZone = tz
        df.locale = locale
        df.setLocalizedDateFormatFromTemplate("Md")

        let wf = DateFormatter()
        wf.timeZone = tz
        wf.locale = locale
        wf.setLocalizedDateFormatFromTemplate("EEE")

        // 各タイムゾーンでの暦日を UTC 上の日付に置き直して日数差を取る
        var mine = Calendar(identifier: .gregorian)
        mine.timeZone = .current
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC")!
        func civilDay(_ c: Calendar) -> Date {
            utc.date(from: c.dateComponents([.year, .month, .day], from: now)) ?? now
        }
        let dayDiff = utc.dateComponents([.day], from: civilDay(mine), to: civilDay(cal)).day ?? 0
        let offset = Double(tz.secondsFromGMT(for: now) - TimeZone.current.secondsFromGMT(for: now)) / 3600

        return Snapshot(time: tf.string(from: now),
                        date: df.string(from: now),
                        weekday: wf.string(from: now),
                        dayOffset: dayDiff,
                        offsetHours: offset,
                        hour: cal.component(.hour, from: now))
    }
}
