import Foundation

let fixture = try String(contentsOfFile: "tests/fixtures/video-ranges.tsv", encoding: .utf8)
let rows = fixture.split(separator: "\n")
for row in rows {
    let fields = row.split(separator: "\t").map(String.init)
    let value = VideoByteRange.parse(fields[0] == "none" ? nil : fields[0], size: Int(fields[1])!)
    if fields[2] == "invalid" { precondition(value == nil, "Accepted invalid range: \(fields[0])") }
    else {
        precondition(value?.lower == Int(fields[2]) && value?.upper == Int(fields[3]))
        precondition(value?.partial == (fields[4] == "true"))
        precondition(value!.lower >= 0 && value!.length > 0)
    }
}
// One answer never carries a whole big video: the rest is asked for piece by piece, to the last byte.
let big = 6_000_000_000, piece = 16 * 1024 * 1024
var next = 0, answers = 0
while next < big { let part = VideoByteRange.parse("bytes=\(next)-", size: big)!.limited(to: piece); precondition(part.lower == next && part.length <= piece && part.partial); next = part.upper + 1; answers += 1 }
precondition(next == big && answers == (big + piece - 1) / piece)
precondition(VideoByteRange.parse(nil, size: big)!.limited(to: piece).length == big)
print("PASS: \(rows.count) video ranges; invalid offsets never reach unsigned conversion")
