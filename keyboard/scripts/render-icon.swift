import AppKit

let side = 1024
let context = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
let canvas = NSRect(x: 0, y: 0, width: side, height: side)
NSGradient(starting: NSColor(calibratedRed: 0.39, green: 0.35, blue: 0.92, alpha: 1), ending: NSColor(calibratedRed: 0.23, green: 0.20, blue: 0.67, alpha: 1))!.draw(in: canvas, angle: -65)
NSColor.white.withAlphaComponent(0.05).setStroke()
for x in stride(from: -400, through: 1300, by: 115) {
    let line = NSBezierPath()
    line.move(to: NSPoint(x: x, y: 0)); line.line(to: NSPoint(x: x + 480, y: 1024))
    line.lineWidth = 1.5; line.stroke()
}
let key = NSBezierPath(roundedRect: NSRect(x: 205, y: 224, width: 614, height: 614), xRadius: 145, yRadius: 145)
NSColor.white.withAlphaComponent(0.10).setFill(); key.fill()
NSColor.white.withAlphaComponent(0.28).setStroke(); key.lineWidth = 3; key.stroke()
let text = "ն" as NSString
let font = NSFont.systemFont(ofSize: 590, weight: .medium)
let attrs: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: NSColor.white]
let textSize = text.size(withAttributes: attrs)
text.draw(at: NSPoint(x: (1024 - textSize.width) / 2, y: (1024 - textSize.height) / 2 + 42), withAttributes: attrs)
let dot = NSBezierPath(ovalIn: NSRect(x: 478, y: 138, width: 68, height: 12))
NSColor.white.withAlphaComponent(0.38).setFill(); dot.fill()
NSGraphicsContext.restoreGraphicsState()
let bitmap = NSBitmapImageRep(cgImage: context.makeImage()!)
let data = bitmap.representation(using: .png, properties: [:])!
try data.write(to: URL(fileURLWithPath: "App/Assets.xcassets/AppIcon.appiconset/AppIcon.png"))

// Direct bundle icons keep local simulator builds independent of actool.
let bundleIcons: [(String, Int)] = [
    ("AppIcon20x20@2x.png", 40), ("AppIcon20x20@3x.png", 60),
    ("AppIcon29x29.png", 29), ("AppIcon29x29@2x.png", 58), ("AppIcon29x29@3x.png", 87),
    ("AppIcon40x40@2x.png", 80), ("AppIcon40x40@3x.png", 120),
    ("AppIcon60x60@2x.png", 120), ("AppIcon60x60@3x.png", 180),
    ("AppIcon76x76.png", 76), ("AppIcon76x76@2x.png", 152), ("AppIcon83.5x83.5@2x.png", 167)
]
let master = context.makeImage()!
for (filename, pixels) in bundleIcons {
    let resized = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8, bytesPerRow: pixels * 4, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    resized.interpolationQuality = .high
    resized.draw(master, in: CGRect(x: 0, y: 0, width: pixels, height: pixels))
    let representation = NSBitmapImageRep(cgImage: resized.makeImage()!)
    try representation.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "App/Resources/\(filename)"))
}
