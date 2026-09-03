// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "imagoro-time",
    platforms: [.macOS(.v13)],
    targets: [
        .executableTarget(
            name: "ImagoroTime",
            path: "Sources/ImagoroTime",
            swiftSettings: [.unsafeFlags(["-parse-as-library"])]
        )
    ]
)
