import Foundation
// Swift 版 Person.swift の Snapshot.make と accentColor の計算を、TimeZone.current と DisplayOptions を引数にして写したもの。
func make(_ tzID: String, now: Date, mineID: String, locale: Locale, seconds: Bool) -> [String: Any] {
    let tz = TimeZone(identifier: tzID)!
    let mineTZ = TimeZone(identifier: mineID)!
    var cal = Calendar(identifier: .gregorian); cal.timeZone = tz
    let tf = DateFormatter(); tf.timeZone = tz; tf.locale = Locale(identifier: "en_US_POSIX"); tf.dateFormat = seconds ? "HH:mm:ss" : "HH:mm"
    let df = DateFormatter(); df.timeZone = tz; df.locale = locale; df.setLocalizedDateFormatFromTemplate("Md")
    let wf = DateFormatter(); wf.timeZone = tz; wf.locale = locale; wf.setLocalizedDateFormatFromTemplate("EEE")
    var mine = Calendar(identifier: .gregorian); mine.timeZone = mineTZ
    var utc = Calendar(identifier: .gregorian); utc.timeZone = TimeZone(identifier: "UTC")!
    func civilDay(_ c: Calendar) -> Date { utc.date(from: c.dateComponents([.year, .month, .day], from: now)) ?? now }
    let dayDiff = utc.dateComponents([.day], from: civilDay(mine), to: civilDay(cal)).day ?? 0
    let offset = Double(tz.secondsFromGMT(for: now) - mineTZ.secondsFromGMT(for: now)) / 3600
    return ["time": tf.string(from: now), "date": df.string(from: now), "weekday": wf.string(from: now), "dayOffset": dayDiff, "offsetHours": offset, "hour": cal.component(.hour, from: now)]
}
func accent(_ name: String) -> Int { let h = name.unicodeScalars.reduce(7) { ($0 &* 31 &+ Int($1.value)) & 0x7fffffff }; return h % 8 }
let instants: [Double] = [
  Date(timeIntervalSince1970: 1796083200).timeIntervalSince1970, // 2026-12-01T00:00Z
  1772953200, 1772953199, // 2026-03-08T07:00Z 前後（New York の夏時間の始まり）
  1793512800, 1793512799, // 2026-11-01T06:00Z 前後（New York の夏時間の終わり）
  1774746000, 1774745999, // 2026-03-29T01:00Z 前後（London）
  1798731000, // 2026-12-31T15:30Z（年末）
  1798761599, // 2026-12-31T23:59:59Z
]
let zones = ["Asia/Tokyo", "America/New_York", "Europe/London", "Asia/Kolkata", "Asia/Kathmandu", "Australia/Eucla", "Pacific/Chatham", "Pacific/Kiritimati", "Pacific/Pago_Pago", "Australia/Lord_Howe", "America/St_Johns", "UTC"]
let mines = ["Asia/Tokyo", "America/Los_Angeles"]
let locales = ["ja_JP": "ja-JP", "en_US": "en-US", "ko_KR": "ko-KR", "zh_Hans_CN": "zh-Hans-CN", "zh_Hant_TW": "zh-Hant-TW"]
var cases: [[String: Any]] = []
for at in instants { for z in zones { for m in mines { for (sl, bl) in locales.sorted(by: { $0.key < $1.key }) {
  let s = at.truncatingRemainder(dividingBy: 2) == 0
  cases.append(["at": Int(at * 1000), "zone": z, "mine": m, "locale": bl, "seconds": s, "expected": make(z, now: Date(timeIntervalSince1970: at), mineID: m, locale: Locale(identifier: sl), seconds: s)])
}}}}
let names = ["Alice", "Bob", "たくま", "김민준", "王伟", "", "🐱", "Zoë"]
let out: [String: Any] = ["snapshots": cases, "accent": names.map { ["name": $0, "index": accent($0)] }]
let data = try! JSONSerialization.data(withJSONObject: out, options: [.sortedKeys])
FileManager.default.createFile(atPath: CommandLine.arguments[1], contents: data)
print(cases.count)
