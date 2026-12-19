import Foundation
import Vision
import ImageIO
import CoreML

// Model files can be overridden with environment variables (defaults built by build.mjs).
let env=ProcessInfo.processInfo.environment
let detectorPath=env["DETECTOR_MLMODELC"].flatMap{$0.isEmpty ? nil : $0} ?? ".runtime/Detector.mlmodelc"
let yoloPath=env["YOLO_MLMODEL"].flatMap{$0.isEmpty ? nil : $0} ?? "models/YOLOv3FP16.mlmodel"
// All coordinates normalized, with origin at the upper left. No identities or facial landmarks.
struct Box: Codable {
    let label: String
    let score: Float
    let rect: [Double]
    var geometry: [String:Double]?
    init(_ name:String, _ confidence:Float, _ box:CGRect) {
        label = name; score = confidence
        rect = [box.minX,1-box.maxY,box.width,box.height].map { Double($0) }
    }
}
struct Result: Codable {
    var people:[Box] = []
    var objects:[Box] = []
    var poses:[Box] = []
    var labels:[String: Float] = [:]
    var reachPairs = 0
    var detector = false
    var elapsed = 0
    var denseTiles = 0
    var imageAspect = 1.0
}
// Only scalar measurements leave the native worker. Angles use pixel coordinates,
// distances use torso length, and y points upward in Vision's coordinate system.
func bodyGeometry(_ point:(Int)->CGPoint?, _ image:CGImage) -> [String:Double] {
    var g=[String:Double]()
    func joint(_ i:Int)->CGPoint? {
        guard let p=point(i) else {return nil}
        return CGPoint(x:p.x * CGFloat(image.width), y:p.y * CGFloat(image.height))
    }
    func mean(_ a:Int,_ b:Int)->CGPoint? {
        let pts=[joint(a),joint(b)].compactMap{$0}
        if pts.count<2 {return pts.first}
        return CGPoint(x:(pts[0].x+pts[1].x)/2, y:(pts[0].y+pts[1].y)/2)
    }
    func dist(_ a:CGPoint,_ b:CGPoint)->Double {
        return Double(hypot(a.x-b.x,a.y-b.y))
    }
    func angle(_ a:CGPoint,_ b:CGPoint,_ c:CGPoint)->Double? {
        let d=dist(a,b)*dist(b,c)
        guard d>2 else {return nil}
        let v=Double((a.x-b.x)*(c.x-b.x)+(a.y-b.y)*(c.y-b.y))/d
        return acos(min(1,max(-1,v))) * 180 / Double.pi
    }
    guard let shoulder=mean(2,3) ?? joint(0),let hip=mean(4,5) ?? joint(1) else{return g}
    let length=dist(shoulder,hip)
    guard length>5 else{return g}
    g["tilt"]=atan2(abs(Double(shoulder.y-hip.y)),abs(Double(shoulder.x-hip.x))) * 180 / Double.pi
    var kneeAngles=[Double](), hipAngles=[Double]()
    for side in 0...1 {
        if let h=joint(4+side),let k=joint(6+side) {
            if let a=joint(8+side),let deg=angle(h,k,a){kneeAngles.append(deg)}
            if let deg=angle(shoulder,h,k){hipAngles.append(deg)}
        }
    }
    if !kneeAngles.isEmpty {g["knee"]=kneeAngles.reduce(0,+)/Double(kneeAngles.count)}
    if !hipAngles.isEmpty {g["hip"]=hipAngles.reduce(0,+)/Double(hipAngles.count)}
    if let knee=mean(6,7) {g["kneeDrop"]=Double(hip.y-knee.y)/length}
    let hands=[joint(10),joint(11)].compactMap{$0}
    let ankles=[joint(8),joint(9)].compactMap{$0}
    if let feet=mean(8,9) {
        g["footDrop"]=Double(hip.y-feet.y)/length
        g["reach"]=dist(shoulder,feet)/length
    }
    if !hands.isEmpty {
        g["handFoot"]=hands.flatMap{h in ankles.map{a in dist(h,a)/length}}.min()
        g["handHigh"]=Double(hands.map{$0.y}.max()! - shoulder.y)/length
    }
    g["visible"]=Double((2...11).compactMap(joint).count)
    return g
}
let allowed = Set("bicycle motorcycle motorbike car taxi vehicle truck bus van bicycle helmet scooter knife cutlery sword umbrella bread baguette fan luggage suitcase bag backpack box cardboard package mask bench street tree building bicycle_rider bicycle_helmet".split(separator:" ").map(String.init))
let objectNames = Set("person bicycle motorcycle motorbike car truck bus knife umbrella suitcase backpack handbag".split(separator:" ").map(String.init))
var loaded: VNCoreMLModel?
func measure(_ raw:Data, mode:String="0") throws -> Result {
    let start = CFAbsoluteTimeGetCurrent()
    guard let source=CGImageSourceCreateWithData(raw as CFData,nil),
        let img=CGImageSourceCreateThumbnailAtIndex(source,0,[kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceThumbnailMaxPixelSize:1920,kCGImageSourceCreateThumbnailWithTransform:true] as CFDictionary)
    else {throw NSError(domain:"image",code:1)}
    var result=Result()
    result.imageAspect=Double(img.width)/Double(img.height)
    let humans=VNDetectHumanRectanglesRequest()
    humans.upperBodyOnly=false
    let poses=VNDetectHumanBodyPoseRequest()
    let labels=VNClassifyImageRequest()
    let handler=VNImageRequestHandler(cgImage:img)
    func runHumanDetector() throws {
        try handler.perform([humans])
        result.people=(humans.results ?? []).map {Box("person",$0.confidence,$0.boundingBox)}
    }
    if mode != "1" {try runHumanDetector()}
    if ["0","3","4"].contains(mode), (try? handler.perform([poses])) != nil {
        var bodies:[(CGRect,[CGPoint])]=[]
        for obs in poses.results ?? [] {
            // Only torso, hip and limb geometry; discard keypoints inside this process.
            let joints:[VNHumanBodyPoseObservation.JointName]=[.neck,.root,.leftShoulder,.rightShoulder,.leftHip,.rightHip,.leftKnee,.rightKnee,.leftAnkle,.rightAnkle,.leftWrist,.rightWrist]
            func point(_ index:Int) -> CGPoint? {
                guard let p=try? obs.recognizedPoint(joints[index]),p.confidence>0.32 else{return nil}
                return p.location
            }
            let pts=joints.indices.compactMap { point($0) }
            guard pts.count >= 5 else {continue}
            let bounds=pts.reduce(CGRect.null){$0.union(CGRect(origin:$1,size:.zero))}
            var state="upright"
            if let top=point(0),let hip=point(1),abs(top.x-hip.x)*CGFloat(img.width)>1.6*abs(top.y-hip.y)*CGFloat(img.height),bounds.width*CGFloat(img.width)>bounds.height*CGFloat(img.height)*1.4 {state="horizontal"}
            var body = Box(state,obs.confidence,bounds)
            if mode == "3" {body.geometry=bodyGeometry(point,img)}
            result.poses.append(body)
            let wrists=[10,11].compactMap {point($0)}
            let torso=[0,1,2,3,4,5].compactMap {point($0)}.reduce(CGRect.null){$0.union(CGRect(origin:$1,size:.zero))}
            if !torso.isNull && torso.height > 0.035 {
                bodies.append((torso.insetBy(dx:-0.025,dy:-0.035),wrists))
            }
        }
        for (i,first) in bodies.enumerated() {
            for second in bodies.dropFirst(i+1) {
                if first.1.contains(where:{second.0.contains($0)}) || second.1.contains(where:{first.0.contains($0)}) {
                    result.reachPairs += 1
                }
            }
        }
    }
    if ["0","6","7","8","9"].contains(mode), (try? handler.perform([labels])) != nil {
        for item in labels.results ?? [] where allowed.contains(item.identifier) && item.confidence>=0.1 {
            result.labels[item.identifier]=item.confidence
        }
    }
    let modelURL=URL(fileURLWithPath:detectorPath)
    if FileManager.default.fileExists(atPath:modelURL.path) {
        if loaded == nil { loaded=try VNCoreMLModel(for: MLModel(contentsOf:modelURL)) }
        guard let model=loaded else {throw NSError(domain:"model",code:4)}
        let objects=VNCoreMLRequest(model:model)
        objects.imageCropAndScaleOption = .scaleFit
        try handler.perform([objects])
        guard let detected=objects.results as? [VNRecognizedObjectObservation] else {throw NSError(domain:"objectFormat",code:2)}
        result.detector=true
        for obj in detected {
            if let label=obj.labels.first,objectNames.contains(label.identifier),label.confidence>=0.25 {
                result.objects.append(Box(label.identifier,label.confidence,obj.boundingBox))
            }
        }
        if mode == "6" {
            // Inspect overlapping square-ish tiles at higher resolution for small, elongated objects.
            let w=Double(img.width),h=Double(img.height)
            for y in 0..<2 {
                for x in 0..<3 {
                    let tile=CGRect(x:Double(x)*w*0.26,y:Double(y)*h*0.23,width:w*0.48,height:h*0.77).integral
                    guard let patch=img.cropping(to:tile) else {continue}
                    let local=VNImageRequestHandler(cgImage:patch)
                    try local.perform([objects,labels])
                    let confusion=(labels.results ?? []).contains(where:{ ["umbrella","bread","baguette","fan"].contains($0.identifier) && $0.confidence>0.55 })
                    if confusion {continue}
                    for obj in objects.results as? [VNRecognizedObjectObservation] ?? [] {
                        guard let l=obj.labels.first,l.identifier=="knife",l.confidence>=0.25 else {continue}
                        let b=obj.boundingBox
                        let mapped=CGRect(x:(tile.minX+b.minX*tile.width)/w,y:1-(tile.minY+(1-b.minY)*tile.height)/h,width:b.width*tile.width/w,height:b.height*tile.height/h)
                        result.objects.append(Box("knife",l.confidence,mapped))
                    }
                }
            }
        }
        if mode == "1" || mode == "5" {
            // Overlapping crops help find small distant pedestrians; client fuses overlapping boxes.
            let w = Double(img.width), h = Double(img.height)
            for y in 0..<2 {
                for x in 0..<3 {
                    let tile = CGRect(x:Double(x)*w*0.29,y:Double(y)*h*0.40,width:w*0.42,height:h*0.60).integral
                    guard let crop = img.cropping(to:tile) else {continue}
                    try VNImageRequestHandler(cgImage:crop).perform([objects])
                    for obs in objects.results as? [VNRecognizedObjectObservation] ?? [] {
                        guard let l=obs.labels.first, l.identifier=="person", l.confidence>0.3 else {continue}
                        let b=obs.boundingBox
                        let mapped=CGRect(x:(tile.minX+b.minX*tile.width)/w,y:1-(tile.minY+(1-b.minY)*tile.height)/h,width:b.width*tile.width/w,height:b.height*tile.height/h)
                        result.objects.append(Box("person",l.confidence,mapped))
                    }
                }
            }
        }
        // A crowded image can contain many small people even when the overview
        // only resolves the first row. Rescan overlapping tiles around evidence,
        // never multiplying counts. The server performs cross-scale suppression.
        if mode == "1" {
            let w=Double(img.width), h=Double(img.height)
            let seeds=result.objects.filter { p in
                p.label=="person" && p.rect[2]<0.11 && p.rect[3]<0.26 && p.rect[2]*w < p.rect[3]*h
            }
            if seeds.count >= 40 && min(w,h) >= 300 {
                func scan(_ factor: Double, _ focus: [Box], _ cap: Int) throws {
                    let size=min(min(w,h),max(136,(max(w,h)*factor).rounded()))
                    let nx=Int(ceil((w-size)/(size*0.8)))+1
                    let ny=Int(ceil((h-size)/(size*0.8)))+1
                    var work=[(CGRect,Int)]()
                    for iy in 0..<ny {
                        for ix in 0..<nx {
                            let left=((w-size)*Double(ix)/Double(max(nx-1,1))).rounded()
                            let top=((h-size)*Double(iy)/Double(max(ny-1,1))).rounded()
                            let tile=CGRect(x:left,y:top,width:size,height:size)
                            let nearby=tile.insetBy(dx:-size*0.24,dy:-size*0.28)
                            let hits=focus.filter { p in
                                nearby.contains(CGPoint(x:(p.rect[0]+p.rect[2]/2)*w,y:(p.rect[1]+p.rect[3]/2)*h))
                            }.count
                            if hits>=2 {work.append((tile,hits))}
                        }
                    }
                    for (tile,_) in work.sorted(by:{$0.1>$1.1}).prefix(cap) {
                        guard let patch=img.cropping(to:tile) else {continue}
                        try VNImageRequestHandler(cgImage:patch).perform([objects])
                        result.denseTiles += 1
                        for o in objects.results as? [VNRecognizedObjectObservation] ?? [] {
                            guard let l=o.labels.first,l.identifier=="person",l.confidence>=0.45 else {continue}
                            let r=o.boundingBox
                            // Don't accept fragments cut off by an internal seam.
                            if (r.minX<0.016 && tile.minX>0) || (r.maxX>0.984 && tile.maxX<w) ||
                               (r.minY<0.016 && tile.maxY<h) || (r.maxY>0.984 && tile.minY>0) {continue}
                            let bb=CGRect(x:(tile.minX+r.minX*size)/w,y:1-(tile.minY+(1-r.minY)*size)/h,
                                          width:r.width*size/w,height:r.height*size/h)
                            result.objects.append(Box("person",l.confidence,bb))
                        }
                    }
                }
                try scan(0.20,seeds,20)
                let distant=result.objects.filter { p in
                    p.label=="person" && p.rect[3]>0 && p.rect[3]<0.054 && p.rect[2]*w<p.rect[3]*h
                }
                if distant.count>=6 {try scan(0.12,distant,10)}
                let middle=seeds.filter{$0.rect[3]>0.05 && $0.rect[3]<0.14}
                if middle.count>=14 {try scan(0.155,middle,4)}
            }
        }
    }
    if mode=="1" && result.denseTiles==0 {try runHumanDetector()}
    if mode=="8" {
        let rects=VNDetectRectanglesRequest()
        rects.minimumAspectRatio=0.4
        rects.maximumObservations=5
        rects.minimumSize=0.24
        rects.minimumConfidence=0.55
        if (try? handler.perform([rects])) != nil {
            for ob in rects.results ?? [] {
                let b=ob.boundingBox
                guard b.width*b.height>0.11,b.width*b.height<0.75 else {continue}
                let nearby=(result.people+result.objects.filter{$0.label=="person"}).contains { p in
                    let person=CGRect(x:p.rect[0],y:1-p.rect[1]-p.rect[3],width:p.rect[2],height:p.rect[3])
                    return person.intersects(b) && b.height>0.32*person.height
                }
                if nearby {
                    result.objects.append(Box("largeRectangle",ob.confidence,b))
                }
            }
        }
    }
    result.elapsed=Int((CFAbsoluteTimeGetCurrent()-start)*1000)
    return result
}
if CommandLine.arguments.contains("--compile") {
    let tmp=try MLModel.compileModel(at:URL(fileURLWithPath:yoloPath))
    try FileManager.default.copyItem(at:tmp,to:URL(fileURLWithPath:detectorPath))
} else if CommandLine.arguments.contains("--worker") {
    while let line=readLine() {
        autoreleasepool {
            do {
                guard let raw=Data(base64Encoded:String(line.dropFirst())) else {throw NSError(domain:"data",code:3)}
                let data=try JSONEncoder().encode(measure(raw,mode:String(line.prefix(1))))
                FileHandle.standardOutput.write(data + Data([10]))
            } catch {FileHandle.standardOutput.write(Data("{\"error\":\"vision\"}\n".utf8))}
        }
    }
} else {
    do {
        let raw=FileHandle.standardInput.readDataToEndOfFile()
        let data=try JSONEncoder().encode(measure(raw))
        FileHandle.standardOutput.write(data)
    } catch { FileHandle.standardError.write(Data("\(error)".utf8));exit(1) }
}
