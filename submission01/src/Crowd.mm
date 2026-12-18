// #01: arm64 / macOS. In-memory JPEG input. No remote requests or on-disk logs.
#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>
#include <onnxruntime_cxx_api.h>
#include <arpa/inet.h>
#include <sys/socket.h>
#include <unistd.h>
#include <algorithm>
#include <chrono>
#include <iostream>
#include <map>
#include <sstream>
#include <mutex>
#include <vector>
#include <cmath>
using namespace std;

struct Counter {
    Ort::Env env{ORT_LOGGING_LEVEL_ERROR,"crowd01"};
    Ort::MemoryInfo mem=Ort::MemoryInfo::CreateCpu(OrtArenaAllocator,OrtMemTypeDefault);
    Ort::Session net{nullptr};
    mutex single;
    Counter() {
        Ort::SessionOptions opt;
        opt.SetIntraOpNumThreads(4); opt.SetInterOpNumThreads(1);
        opt.AddConfigEntry("session.intra_op.allow_spinning","0");
        net=Ort::Session(env,"bin/rt.onnx",opt);
    }
    NSArray *run(CGImageRef im, bool flip) {
        constexpr int D=640, N=D*D;
        vector<unsigned char> rgba(4*N);
        auto cs=CGColorSpaceCreateDeviceRGB();
        auto ctx=CGBitmapContextCreate(rgba.data(),D,D,8,D*4,cs,kCGImageAlphaPremultipliedLast|kCGBitmapByteOrder32Big);
        CGColorSpaceRelease(cs);
        if(!ctx) throw runtime_error("RGB");
        CGContextSetInterpolationQuality(ctx,kCGInterpolationHigh);
        if(flip){CGContextTranslateCTM(ctx,D,0);CGContextScaleCTM(ctx,-1,1);}
        CGContextDrawImage(ctx,CGRectMake(0,0,D,D),im);
        CGContextRelease(ctx);
        vector<float> v(3*N);
        for(int c=0;c<3;c++) for(int i=0;i<N;i++) v[c*N+i]=rgba[i*4+c]/255.f;
        int64_t shape[]={1,3,D,D};
        auto input=Ort::Value::CreateTensor<float>(mem,v.data(),v.size(),shape,4);
        const char *ins[]={"pixel_values"},*outs[]={"logits","pred_boxes"};
        auto out=net.Run(Ort::RunOptions{nullptr},ins,&input,1,outs,2);
        auto s=out[0].GetTensorTypeAndShapeInfo().GetShape();
        if(s.size()!=3 || s[2]!=80 || out[1].GetTensorTypeAndShapeInfo().GetElementCount()!=s[1]*4) throw runtime_error("shape");
        const float *logits=out[0].GetTensorData<float>(),*box=out[1].GetTensorData<float>();
        NSMutableArray *people=[NSMutableArray array];
        for(int i=0;i<s[1];i++) {
            const float* row=logits+i*80;
            if(max_element(row,row+80)!=row) continue; // class 0 only
            float p=1.f/(1.f+expf(-row[0]));
            if(!(p>.125f))continue;
            float x=flip?1-box[4*i]:box[4*i],y=box[4*i+1],w=box[4*i+2],h=box[4*i+3];
            float l=max(x-w/2,0.f),t=max(y-h/2,0.f),r=min(x+w/2,1.f),b=min(y+h/2,1.f);
            if(l<r && t<b) [people addObject:@{@"label":@"person",@"score":@(p),@"rect":@[@(l),@(t),@(r-l),@(b-t)]}];
        }
        return people;
    }
    NSData *predict(NSData *data,bool tile=false) {
        lock_guard<mutex> guard(single);
        auto start=chrono::steady_clock::now();
        auto src=CGImageSourceCreateWithData((__bridge CFDataRef)data,nil);
        if(!src)throw runtime_error("decode");
        auto img=CGImageSourceCreateImageAtIndex(src,0,(__bridge CFDictionaryRef)@{(__bridge NSString*)kCGImageSourceShouldCache:@NO});
        CFRelease(src);
        if(!img)throw runtime_error("image");
        unique_ptr<remove_pointer_t<CGImageRef>,decltype(&CGImageRelease)> release(img,CGImageRelease);
        if(CGImageGetWidth(img)>1800 || CGImageGetHeight(img)>1800)throw runtime_error("dimensions");
        NSArray *objects=run(img,false),*other=tile?@[]:run(img,true);
        auto ms=chrono::duration_cast<chrono::milliseconds>(chrono::steady_clock::now()-start).count();
        return [NSJSONSerialization dataWithJSONObject:@{@"objects":objects,@"other":other,@"elapsed":@(ms)} options:0 error:nil];
    }
};

void writeAll(int fd,const char *bytes,size_t length){
    while(length>0){ssize_t n=send(fd,bytes,length,0); if(n<=0)return;bytes+=n;length-=n;}
}
void sendReply(int fd,int code,string type="text/plain",NSData *body=nil){
    string h="HTTP/1.1 "+to_string(code)+(code==200?" OK":" Error")+"\r\nContent-Type: "+type+
      "\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n"
      "Content-Security-Policy: default-src 'none'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'\r\nContent-Length: "+to_string(body.length)+"\r\n\r\n";
    writeAll(fd,h.data(),h.size());
    if(body.length)writeAll(fd,(const char*)body.bytes,body.length);
}
void serve(int fd,Counter& engine){
    timeval timeout{8,0};
    setsockopt(fd,SOL_SOCKET,SO_RCVTIMEO,&timeout,sizeof(timeout));
    setsockopt(fd,SOL_SOCKET,SO_SNDTIMEO,&timeout,sizeof(timeout));
    string request;
    auto receive=[&]{
        char chunk[16384];
        ssize_t n=recv(fd,chunk,sizeof(chunk),0);
        if(n<=0)return false;
        request.append(chunk,n);return true;
    };
    size_t end;
    while((end=request.find("\r\n\r\n"))==string::npos)
        if(request.size()>24576 || !receive())return;
    istringstream header(request.substr(0,end));
    string method,path,version,line;
    header>>method>>path>>version;
    getline(header,line);
    map<string,string> headers;
    while(getline(header,line)){
        if(!line.empty()&&line.back()=='\r')line.pop_back();
        size_t c=line.find(':');if(c==string::npos)return sendReply(fd,400);
        auto key=line.substr(0,c); for(auto &ch:key)ch=tolower((unsigned char)ch);
        auto pos=line.find_first_not_of(" \t",c+1);
        if(headers.count(key))return sendReply(fd,400);
        headers[key]=pos==string::npos?"":line.substr(pos);
    }
    const string host="127.0.0.1:4631";
    if(headers["host"]!=host||(!headers["origin"].empty()&&headers["origin"]!="http://"+host))return sendReply(fd,403);
    path=path.substr(0,path.find('?'));
    if(headers["sec-fetch-site"]=="cross-site" && !(method=="GET"&&path=="/"&&headers["sec-fetch-mode"]=="navigate"&&headers["sec-fetch-dest"]=="document"))return sendReply(fd,403);
    if(method=="GET"){
        if(path=="/health")return sendReply(fd,200,"text/plain",[@"JA01-RT18-dense-ready" dataUsingEncoding:NSUTF8StringEncoding]);
        const static map<string,string> assets={{"/","text/html; charset=utf-8"},{"/wave.svg","image/svg+xml"},{"/ui.js","text/javascript; charset=utf-8"},{"/ui.css","text/css; charset=utf-8"},{"/frame0.png","image/png"},{"/frame1.png","image/png"},{"/frame2.png","image/png"},{"/frame3.png","image/png"},{"/crowd.png","image/png"}};
        auto it=assets.find(path);if(it==assets.end())return sendReply(fd,404);
        string name=path=="/"?"app/index.html":"app"+path;
        NSData *data=[NSData dataWithContentsOfFile:@(name.c_str())];
        return sendReply(fd,data?200:404,it->second,data);
    }
    if(method!="POST"||path!="/count"||headers["origin"]!="http://"+host||headers["x-ja01"]!="1"||headers["content-type"]!="image/jpeg"||headers.count("transfer-encoding"))return sendReply(fd,403);
    auto len=headers["content-length"];
    if(len.empty()||len.size()>7||len.find_first_not_of("0123456789")!=string::npos)return sendReply(fd,400);
    size_t size=stoul(len),start=end+4;
    if(size<4||size>6000000)return sendReply(fd,413);
    while(request.size()<start+size)if(!receive())return;
    if(request.compare(start,2,"\xff\xd8")!=0)return sendReply(fd,400);
    NSData *data=[NSData dataWithBytesNoCopy:request.data()+start length:size freeWhenDone:NO];
    sendReply(fd,200,"application/json",engine.predict(data,headers["x-ja01-tile"]=="1"));
}
int main(){
  @autoreleasepool {
    try{
        signal(SIGPIPE,SIG_IGN);
        int listener=socket(AF_INET,SOCK_STREAM,0),one=1;
        setsockopt(listener,SOL_SOCKET,SO_REUSEADDR,&one,sizeof(one));
        sockaddr_in a={};a.sin_family=AF_INET;a.sin_port=htons(4631);a.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
        if(::bind(listener,(sockaddr*)&a,sizeof(a))) throw runtime_error("127.0.0.1:4631 unavailable");
        Counter engine;
        engine.predict([NSData dataWithContentsOfFile:@"app/frame0.png"]); // warmup only
        if(listen(listener,16))throw runtime_error("listen");
        cout<<"江岸智巡 #01 | http://127.0.0.1:4631/ | Ctrl+C 停止"<<endl;
        Counter *ref=&engine;
        auto slots=dispatch_semaphore_create(12);
        while(true) {
            int fd=accept(listener,nullptr,nullptr); if(fd<0)continue;
            if(dispatch_semaphore_wait(slots,DISPATCH_TIME_NOW)){close(fd);continue;}
            dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
                @autoreleasepool{
                    try{serve(fd,*ref);}catch(...){sendReply(fd,400);}
                    close(fd);dispatch_semaphore_signal(slots);
                }
            });
        }
    }catch(const exception& e){cerr<<e.what()<<endl;return 1;}
  }
}

