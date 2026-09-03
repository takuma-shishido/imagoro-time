import AppKit

/// ドロップダウンの 1 人分カード。
final class PersonRowView: NSView {
    static let width: CGFloat = 320
    static let height: CGFloat = 58

    private let avatar = NSImageView()
    private let nameLabel = NSTextField(labelWithString: "")
    private let subLabel = NSTextField(labelWithString: "")
    private let timeLabel = NSTextField(labelWithString: "")
    private let metaLabel = NSTextField(labelWithString: "")
    private let phaseIcon = NSImageView()
    private var hovering = false { didSet { needsDisplay = true } }
    private var tracking: NSTrackingArea?

    init(person: Person, snapshot s: Snapshot) {
        super.init(frame: NSRect(x: 0, y: 0, width: Self.width, height: Self.height))
        autoresizingMask = [.width] // NSMenu がメニュー幅に合わせて広げてくれる

        avatar.image = Avatar.image(person, side: 36)
        avatar.imageScaling = .scaleProportionallyUpOrDown

        nameLabel.stringValue = person.name
        nameLabel.font = .systemFont(ofSize: 13, weight: .semibold)
        nameLabel.lineBreakMode = .byTruncatingTail

        let city = person.timeZoneID.split(separator: "/").last.map { $0.replacingOccurrences(of: "_", with: " ") } ?? person.timeZoneID
        subLabel.stringValue = "\(city) · \(s.offsetText)"
        subLabel.font = .systemFont(ofSize: 11)
        subLabel.textColor = .secondaryLabelColor
        subLabel.lineBreakMode = .byTruncatingTail

        timeLabel.stringValue = s.time
        timeLabel.font = .monospacedDigitSystemFont(ofSize: 20, weight: .medium)
        timeLabel.alignment = .right

        var meta = "\(s.date) (\(s.weekday))"
        if let d = s.dayText { meta += " · \(d)" }
        metaLabel.stringValue = meta
        metaLabel.font = .systemFont(ofSize: 11)
        metaLabel.textColor = .secondaryLabelColor
        metaLabel.alignment = .right

        phaseIcon.image = NSImage(systemSymbolName: s.phase.symbol, accessibilityDescription: s.phase.label)
        phaseIcon.contentTintColor = .secondaryLabelColor
        phaseIcon.symbolConfiguration = .init(pointSize: 11, weight: .regular)
        phaseIcon.toolTip = s.phase.label

        for v in [avatar, nameLabel, subLabel, timeLabel, metaLabel, phaseIcon] {
            v.translatesAutoresizingMaskIntoConstraints = false
            addSubview(v)
        }
        NSLayoutConstraint.activate([
            avatar.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 14),
            avatar.centerYAnchor.constraint(equalTo: centerYAnchor),
            avatar.widthAnchor.constraint(equalToConstant: 36),
            avatar.heightAnchor.constraint(equalToConstant: 36),

            nameLabel.leadingAnchor.constraint(equalTo: avatar.trailingAnchor, constant: 10),
            nameLabel.topAnchor.constraint(equalTo: topAnchor, constant: 11),
            subLabel.leadingAnchor.constraint(equalTo: nameLabel.leadingAnchor),
            subLabel.topAnchor.constraint(equalTo: nameLabel.bottomAnchor, constant: 1),

            timeLabel.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -16),
            timeLabel.topAnchor.constraint(equalTo: topAnchor, constant: 7),
            metaLabel.trailingAnchor.constraint(equalTo: timeLabel.trailingAnchor),
            metaLabel.topAnchor.constraint(equalTo: timeLabel.bottomAnchor, constant: -1),
            phaseIcon.trailingAnchor.constraint(equalTo: metaLabel.leadingAnchor, constant: -4),
            phaseIcon.centerYAnchor.constraint(equalTo: metaLabel.centerYAnchor),

            nameLabel.trailingAnchor.constraint(lessThanOrEqualTo: timeLabel.leadingAnchor, constant: -8),
            subLabel.trailingAnchor.constraint(lessThanOrEqualTo: phaseIcon.leadingAnchor, constant: -8),
        ])
    }

    required init?(coder: NSCoder) { fatalError() }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let t = tracking { removeTrackingArea(t) }
        let t = NSTrackingArea(rect: bounds, options: [.mouseEnteredAndExited, .activeAlways], owner: self)
        addTrackingArea(t)
        tracking = t
    }
    override func mouseEntered(with event: NSEvent) { hovering = true }
    override func mouseExited(with event: NSEvent) { hovering = false }

    override func draw(_ dirtyRect: NSRect) {
        // enclosingMenuItem?.isHighlighted は custom view では立たないので自前ハイライト
        if hovering || (enclosingMenuItem?.isHighlighted ?? false) {
            let r = bounds.insetBy(dx: 6, dy: 2)
            NSColor.selectedContentBackgroundColor.withAlphaComponent(0.18).setFill()
            NSBezierPath(roundedRect: r, xRadius: 6, yRadius: 6).fill()
        }
    }
}

/// 「自分」の行 (小さく控えめに)。
final class SelfRowView: NSView {
    init(snapshot s: Snapshot) {
        super.init(frame: NSRect(x: 0, y: 0, width: PersonRowView.width, height: 26))
        autoresizingMask = [.width]
        let l = NSTextField(labelWithString: "\(L10n.t(.me))  \(s.time)  \(s.date) (\(s.weekday))  ·  \(TimeZone.current.identifier)")
        l.font = .monospacedDigitSystemFont(ofSize: 11, weight: .regular)
        l.textColor = .tertiaryLabelColor
        l.lineBreakMode = .byTruncatingMiddle
        l.translatesAutoresizingMaskIntoConstraints = false
        addSubview(l)
        NSLayoutConstraint.activate([
            l.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 14),
            l.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor, constant: -14),
            l.centerYAnchor.constraint(equalTo: centerYAnchor),
        ])
    }
    required init?(coder: NSCoder) { fatalError() }
}
