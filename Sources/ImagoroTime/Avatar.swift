import AppKit

/// 丸いアイコン (画像 / 絵文字 / 頭文字) を描く。
enum Avatar {
    static func draw(_ person: Person, in rect: NSRect) {
        let path = NSBezierPath(ovalIn: rect)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }

        if let img = person.iconImage {
            path.addClip()
            // aspect fill
            let s = max(rect.width / img.size.width, rect.height / img.size.height)
            let w = img.size.width * s, h = img.size.height * s
            let r = NSRect(x: rect.midX - w / 2, y: rect.midY - h / 2, width: w, height: h)
            img.draw(in: r, from: .zero, operation: .sourceOver, fraction: 1)
            return
        }

        let mark = person.textMark
        let isEmoji = mark.unicodeScalars.contains { $0.properties.isEmojiPresentation || $0.value > 0x1F000 }
        if isEmoji {
            // 絵文字は背景無しでそのまま
            let font = NSFont.systemFont(ofSize: rect.height * 0.78)
            let str = NSAttributedString(string: mark, attributes: [.font: font])
            let sz = str.size()
            str.draw(at: NSPoint(x: rect.midX - sz.width / 2, y: rect.midY - sz.height / 2))
        } else {
            person.accentColor.setFill()
            path.fill()
            let font = NSFont.systemFont(ofSize: rect.height * 0.52, weight: .semibold)
            let str = NSAttributedString(string: mark, attributes: [.font: font, .foregroundColor: NSColor.white])
            let sz = str.size()
            str.draw(at: NSPoint(x: rect.midX - sz.width / 2, y: rect.midY - sz.height / 2))
        }
    }

    static func image(_ person: Person, side: CGFloat) -> NSImage {
        NSImage(size: NSSize(width: side, height: side), flipped: false) { rect in
            draw(person, in: rect)
            return true
        }
    }
}

/// メニューバーに載せる 1 枚絵を組み立てる。
enum StatusBarRenderer {
    static let height: CGFloat = 22
    static let iconSide: CGFloat = 16
    static let gap: CGFloat = 4
    static let groupGap: CGFloat = 12

    struct Segment {
        let person: Person
        let text: NSAttributedString
    }

    static func segments(_ people: [Person], now: Date) -> [Segment] {
        let mono = NSFont.monospacedDigitSystemFont(ofSize: 13, weight: .medium)
        let small = NSFont.systemFont(ofSize: 10, weight: .regular)
        return people.map { p in
            let s = Snapshot.make(for: p.timeZoneID, now: now)
            let str = NSMutableAttributedString()
            if DisplayOptions.showName {
                str.append(NSAttributedString(string: p.name + " ", attributes: [.font: small]))
            }
            str.append(NSAttributedString(string: s.time, attributes: [.font: mono]))
            var extra: [String] = []
            if DisplayOptions.showDate { extra.append(s.date) }
            if DisplayOptions.showWeekday { extra.append("(\(s.weekday))") }
            if !extra.isEmpty {
                str.append(NSAttributedString(string: " " + extra.joined(separator: ""), attributes: [.font: small]))
            }
            return Segment(person: p, text: str)
        }
    }

    static func render(_ people: [Person], now: Date) -> NSImage {
        let segs = segments(people, now: now)
        var width: CGFloat = 0
        for (i, s) in segs.enumerated() {
            width += iconSide + gap + ceil(s.text.size().width)
            if i < segs.count - 1 { width += groupGap }
        }
        width = max(width, 1)

        let img = NSImage(size: NSSize(width: width, height: height), flipped: false) { _ in
            var x: CGFloat = 0
            for s in segs {
                Avatar.draw(s.person, in: NSRect(x: x, y: (height - iconSide) / 2, width: iconSide, height: iconSide))
                x += iconSide + gap
                let sz = s.text.size()
                // 文字色は後で template 扱いにしないので、メニューバー配色に追従する labelColor を使う
                let colored = NSMutableAttributedString(attributedString: s.text)
                colored.addAttribute(.foregroundColor, value: NSColor.labelColor,
                                     range: NSRange(location: 0, length: colored.length))
                colored.draw(at: NSPoint(x: x, y: (height - sz.height) / 2))
                x += ceil(sz.width) + groupGap
            }
            return true
        }
        img.isTemplate = false
        return img
    }
}
