// Prints the Chinese and English text found in an image. Usage: ocr <image path>
import Foundation
import Vision
import AppKit
guard CommandLine.arguments.count > 1,
      let image = NSImage(contentsOfFile: CommandLine.arguments[1])?.cgImage(forProposedRect: nil, context: nil, hints: nil)
else { FileHandle.standardError.write("Cannot read image\n".data(using: .utf8)!); exit(1) }
let request = VNRecognizeTextRequest()
request.recognitionLanguages = ["zh-Hans", "zh-Hant", "en-US"]
request.recognitionLevel = .accurate
do { try VNImageRequestHandler(cgImage: image).perform([request]) } catch { FileHandle.standardError.write("\(error)\n".data(using: .utf8)!); exit(1) }
print((request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n"))
