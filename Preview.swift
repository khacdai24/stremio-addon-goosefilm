// Small, non-activating AppKit panel. Uses the frontmost Stremio window's
// bounds and the cursor position. No screen recording or Accessibility access.
import AppKit
import Foundation

let previewSwitch = URL(fileURLWithPath: CommandLine.arguments[0]).deletingLastPathComponent().appendingPathComponent(".preview-off").path
let bundle = "com.westbridge.stremio5-mac"
struct Rail {
    let box: NSRect
    let unit: CGFloat
    let left: CGFloat
    let length: CGFloat
    init(_ rect: NSRect) {
        box = rect
        let w = rect.width
        let rem: CGFloat = w <= 1600 ? 14 : (w <= 2200 ? 15 : (w <= 2800 ? 16 : 18))
        unit = rem
        let inset = (w <= 640 ? 8.2 : 8.7) * rem
        left = rect.minX + inset
        length = w - 2 * inset
    }
    func position(_ p: NSPoint) -> Double? {
        guard length > 50, box.height > unit * 13, p.x >= left, p.x <= left + length,
              abs(p.y - box.minY - unit * 5.75) <= unit * 1.25 else { return nil }
        return Double((p.x - left)/length)
    }
    func frame(_ p: NSPoint) -> NSRect {
        let w = min(240, floor(box.width * 0.32),floor((box.height-11*unit-34)*16/9))
        let x = max(box.minX+8,min(p.x-w/2,box.maxX-w-8))
        return NSRect(x:round(x),y:round(box.minY+10.75*unit),width:w,height:round(w*9/16))
    }
}
func segment(_ fraction: Double, _ ends:[Int]) -> Int {
    guard !ends.isEmpty else {return -1}
    let time = fraction * Double(ends.last!)
    var lo = 0, hi = ends.count-1
    while lo < hi {
        let mid = (lo+hi)/2
        if Double(ends[mid]) <= time {lo = mid+1} else {hi = mid}
    }
    return lo
}
func windowBounds(_ pid:pid_t) -> NSRect? {
    guard let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly,.excludeDesktopElements],kCGNullWindowID) as? [[String:Any]],
          let main = NSScreen.screens.first else {return nil}
    for info in all {
        guard info[kCGWindowOwnerPID as String] as? Int32 == pid,
              info[kCGWindowLayer as String] as? Int == 0,
              let b=info[kCGWindowBounds as String] as? [String:CGFloat],
              let x=b["X"],let y=b["Y"],let w=b["Width"],let h=b["Height"],
              w>=320,h>=250 else {continue}
        return NSRect(x:x,y:main.frame.maxY-y-h,width:w,height:h)
    }
    return nil
}
final class PreviewPanel: NSPanel {
    override var canBecomeKey:Bool {false}
    override var canBecomeMain:Bool {false}
    let picture = NSImageView()
    init() {
        super.init(contentRect:NSRect(x:0,y:0,width:240,height:135),
                   styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        isFloatingPanel=true
        level = .floating
        isOpaque=false
        backgroundColor = .clear
        hasShadow=true
        hidesOnDeactivate=false
        ignoresMouseEvents=true
        isReleasedWhenClosed=false
        isExcludedFromWindowsMenu=true
        animationBehavior = .none
        collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary,.ignoresCycle,.transient]
        picture.wantsLayer=true
        picture.imageScaling = .scaleProportionallyUpOrDown
        picture.layer?.cornerRadius=8
        picture.layer?.masksToBounds=true
        picture.layer?.backgroundColor=NSColor(calibratedWhite:0.04,alpha:1).cgColor
        picture.layer?.borderColor=NSColor.white.withAlphaComponent(0.36).cgColor
        picture.layer?.borderWidth=1
        picture.setAccessibilityElement(false)
        contentView=picture
    }
    func put(_ image:NSImage,at frame:NSRect) {
        if self.frame != frame {setFrame(frame,display:true)}
        if picture.image !== image {picture.image=image}
        if !isVisible {orderFrontRegardless()}
    }
}
func emit(_ seq:Int,_ index:Int) {
    FileHandle.standardOutput.write(Data("{\"seq\":\(seq),\"index\":\(index)}\n".utf8))
}
final class Controller {
    var ends:[Int]=[]
    var seq=0, target = -1, asked=false
    var thumbnail:NSImage?
    var waitSince=0.0, moved=0.0
    var cached=Set<Int>()
    var prior=NSPoint(x:-1000,y:-1000)
    var lastGeometry=0.0
    var bounds:NSRect?
    let panel=PreviewPanel()
    var process:pid_t=0
    var timer:Timer?
    let born=ProcessInfo.processInfo.systemUptime
    var lastActive=ProcessInfo.processInfo.systemUptime
    var front=false
    var ready=false
    func reset() {
        if panel.isVisible {panel.orderOut(nil)}
        if target>=0 {
            seq+=1
            if asked && thumbnail==nil {emit(seq,-1)}
        }
        thumbnail=nil
        target = -1
        asked=false
    }
    func update(_ blob:Data) {
        guard let msg = try? JSONSerialization.jsonObject(with: blob) as? [String:Any] else {return}
        if let times=msg["ends"] as? [Int],!times.isEmpty {
            ends=times
            ready=true
            watch()
            return
        }
        guard msg["seq"] as? Int == seq, target>=0,let data=msg["image"] as? String else {return}
        if !data.isEmpty,let b=Data(base64Encoded:data),let image=NSImage(data:b) {thumbnail=image;cached.insert(target)}
        else {thumbnail=nil}
    }
    func watch() {
        guard ready else {return}
        if FileManager.default.fileExists(atPath:previewSwitch) {exit(0)}
        let open=NSRunningApplication.runningApplications(withBundleIdentifier:bundle)
        let now=ProcessInfo.processInfo.systemUptime
        if process == 0 { process=open.first?.processIdentifier ?? 0 }
        if (process != 0 && !open.contains(where:{$0.processIdentifier==process})) ||
            (process == 0 && now-born>8) || now-born>21600 {exit(0)}
        let active=process != 0 && NSWorkspace.shared.frontmostApplication?.processIdentifier == process
        if active != front || timer==nil {
            front=active
            if !active {reset();bounds=nil;lastGeometry=0}
            timer?.invalidate()
            let t=Timer(timeInterval:active ? 0.04 : 0.6,repeats:true){[weak self] _ in self?.tick()}
            t.tolerance=active ? 0.008 : 0.2
            RunLoop.main.add(t,forMode:.common)
            timer=t
        }
    }
    func tick() {
        let now=ProcessInfo.processInfo.systemUptime
        if !front || NSWorkspace.shared.frontmostApplication?.processIdentifier != process ||
            now-lastActive>1 {
            watch()
            lastActive=now
        }
        guard front else {return}

        let p=NSEvent.mouseLocation
        if p != prior {prior=p;moved=now}
        if now-moved>4.0 || NSEvent.pressedMouseButtons != 0 {
            reset()
            return
        }
        if now-lastGeometry>0.30 {
            lastGeometry=now
            bounds=windowBounds(process)
        }
        guard let box=bounds else {reset();return}
        let rail=Rail(box)
        guard let f=rail.position(p) else {reset();return}
        // Ignore the normal arrow on blank pages. WebKit renders the seek
        // control as a pointer. Some macOS builds return a generic 16px icon.
        if let cursor=NSCursor.currentSystem, cursor.hotSpot == NSCursor.arrow.hotSpot,
           cursor.image.size == NSCursor.arrow.image.size {reset();return}
        hover(rail,p,f,now)
    }
    func hover(_ rail:Rail,_ p:NSPoint,_ f:Double,_ now:Double) {
        let index=segment(f,ends)
        if index != target {
            reset()
            target=index
            waitSince=now
        }
        if index<0 {return}
        if !asked && now-waitSince >= (cached.contains(index) ? 0 : 0.11) {
            seq+=1
            asked=true
            emit(seq,index)
        }
        if let image=thumbnail {panel.put(image,at:rail.frame(p))}
    }
}

let app=NSApplication.shared
app.setActivationPolicy(.accessory)
if CommandLine.arguments.contains("--check") {
    let rail=Rail(NSRect(x:0,y:0,width:850,height:553))
    let p=NSPoint(x:(765.0-74.0)*850/1132,y:(786.0-679.0)*553/736)
    guard let ratio=rail.position(p),abs(ratio*9391.72-6151)<4,
          rail.position(NSPoint(x:424,y:33))==nil,
          rail.frame(p).minY>140, segment(0.25,[1000,4000])==1,
          segment(1,[10,20,40])==2,segment(0,[10,20])==0 else {exit(9)}
    let panel=PreviewPanel()
    guard panel.ignoresMouseEvents,!panel.canBecomeKey,!panel.canBecomeMain else {exit(10)}
    for width in [620,850,1300,1920,2500,3200] {
        let bar=Rail(NSRect(x:-900,y:40,width:width,height:500))
        guard let f=bar.position(NSPoint(x:bar.box.midX,y:40+5.75*bar.unit)),
           abs(f-0.5)<0.0001 else {exit(11)}
    }
    let stremio=NSRunningApplication.runningApplications(withBundleIdentifier:bundle).first
    print("geometry OK, time near screenshot",Int(ratio*9391.72),"Stremio bounds",stremio.flatMap{windowBounds($0.processIdentifier)} as Any)
    exit(0)
}
let control=Controller()
DispatchQueue.global(qos:.userInitiated).async {
    while let line=readLine() {
        let blob=Data(line.utf8)
        DispatchQueue.main.async {control.update(blob)}
    }
    DispatchQueue.main.async {exit(0)}
}
app.run()
