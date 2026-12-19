#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>
#include <onnxruntime_cxx_api.h>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <vector>
#include <map>
using namespace std;
using Tensor=Ort::Value;
const char* labels[]={"person","bicycle","car","motorcycle","airplane","bus","train","truck","boat","traffic light","fire hydrant","stop sign","parking meter","bench","bird","cat","dog","horse","sheep","cow","elephant","bear","zebra","giraffe","backpack","umbrella","handbag","tie","suitcase","frisbee","skis","snowboard","sports ball","kite","baseball bat","baseball glove","skateboard","surfboard","tennis racket","bottle","wine glass","cup","fork","knife","spoon","bowl","banana","apple","sandwich","orange","broccoli","carrot","hot dog","pizza","donut","cake","chair","couch","potted plant","bed","dining table","toilet","tv","laptop","mouse","remote","keyboard","cell phone","microwave","oven","toaster","sink","refrigerator","book","clock","vase","scissors","teddy bear","hair drier","toothbrush"};
Ort::Env env(ORT_LOGGING_LEVEL_ERROR,"offline");
// Model files can be overridden with environment variables; defaults are the
// files fetched by native/fetch-models.mjs and checked against models/v2.sha256.
string setting(const char* name,const char* fallback){const char* v=getenv(name);return v&&*v?string(v):string(fallback);}
const string rtPath=setting("RTDETR_ONNX","models/rt.onnx"),
 visionPath=setting("CLIP_VISION_ONNX","models/clip-vision.onnx"),
 textPath=setting("CLIP_TEXT_ONNX","models/clip-text.onnx"),
 tokensPath=setting("CLIP_TOKENS_JSON",".runtime/tokens.json");
NSString* base(const string& path){return [@(path.c_str()) lastPathComponent];}
Ort::MemoryInfo mem=Ort::MemoryInfo::CreateCpu(OrtArenaAllocator,OrtMemTypeDefault);
Ort::Session model(const char* file){
 Ort::SessionOptions opts;opts.SetIntraOpNumThreads(4); opts.SetInterOpNumThreads(1);
 opts.AddConfigEntry("session.intra_op.allow_spinning","0");
 Ort::Session s(env,file,opts);Ort::AllocatorWithDefaultOptions a;
 cerr<<file<<":";
 for(size_t i=0;i<s.GetInputCount();++i)cerr<<" "<<s.GetInputNameAllocated(i,a).get();
 cerr<<" ->";
 for(size_t i=0;i<s.GetOutputCount();++i)cerr<<" "<<s.GetOutputNameAllocated(i,a).get();
 cerr<<endl;
 return s;
}
bool mirror=false;
vector<float> pixels(CGImageRef im,int d,bool clip){
 size_t n=d*d;
 vector<unsigned char> rgba(n*4);
 auto cs=CGColorSpaceCreateDeviceRGB();
 auto ctx=CGBitmapContextCreate(rgba.data(),d,d,8,4*d,cs,kCGImageAlphaPremultipliedLast|kCGBitmapByteOrder32Big);
 CGColorSpaceRelease(cs);
 if(!ctx)throw runtime_error("context");
 CGContextSetInterpolationQuality(ctx,kCGInterpolationHigh);
 if(mirror){CGContextTranslateCTM(ctx,d,0);CGContextScaleCTM(ctx,-1,1);}
 CGContextDrawImage(ctx,CGRectMake(0,0,d,d),im);
 CGContextRelease(ctx);
 vector<float> v(n*3);
 float mean[]={.48145466f,.4578275f,.40821073f},sd[]={.26862954f,.26130258f,.27577711f};
 for(int c=0;c<3;++c)for(int i=0;i<n;++i){float f=rgba[i*4+c]/255.f;v[n*c+i]=clip?(f-mean[c])/sd[c]:f;}
 return v;
}
vector<Tensor> predict(Ort::Session& s,CGImageRef im,bool clip){
 int64_t d=clip?224:640,shape[]={1,3,d,d};
 auto data=pixels(im,d,clip);
 auto input=Tensor::CreateTensor<float>(mem,data.data(),data.size(),shape,4);
 const char *ins[]={"pixel_values"},*outs[]={"logits","pred_boxes"},*co[]={"image_embeds"};
 return s.Run(Ort::RunOptions{nullptr},ins,&input,1,clip?co:outs,clip?1:2);
}
vector<float> unit(Tensor& t){
 if(t.GetTensorTypeAndShapeInfo().GetElementCount()!=512)throw runtime_error("embedding shape");
 auto p=t.GetTensorData<float>();vector<float> v(p,p+512);float ss=1e-12;
 for(auto x:v)ss+=x*x;for(auto& x:v)x/=sqrtf(ss);return v;
}
vector<float> encodeText(Ort::Session& s,vector<int64_t> ids){
 if(ids.size()<2||ids.size()>77)throw runtime_error("token length");
 int64_t shape[]={1,(int64_t)ids.size()};
 vector<int64_t> mask(ids.size(),1);
 const char *names[]={"input_ids","attention_mask"},*outs[]={"text_embeds"};
 Tensor ins[]={Tensor::CreateTensor<int64_t>(mem,ids.data(),ids.size(),shape,2),Tensor::CreateTensor<int64_t>(mem,mask.data(),mask.size(),shape,2)};
 auto output=s.Run(Ort::RunOptions{nullptr},names,ins,s.GetInputCount(),outs,1);
 return unit(output[0]);
}
// Fixed prompts are encoded once at start-up; free English prompts (#09) are
// tokenized by native/prompts.mjs and encoded on demand through mode T.
map<string,vector<float>> prompts(Ort::Session& s){
 NSData *raw=[NSData dataWithContentsOfFile:@(tokensPath.c_str())];
 NSDictionary *data=raw?[NSJSONSerialization JSONObjectWithData:raw options:0 error:nil]:nil;
 map<string,vector<float>> rows;
 for(NSString *key in data){
  vector<int64_t> ids;
  for(NSNumber *num in data[key])ids.push_back(num.longLongValue);
  rows[key.UTF8String]=encodeText(s,ids);
 }
 if(rows.empty())throw runtime_error("no prompts");
 return rows;
}
NSArray* floats(const vector<float>& v){
 NSMutableArray* out=[NSMutableArray arrayWithCapacity:v.size()];
 for(auto x:v)[out addObject:@(roundf(x*1e5f)/1e5f)];
 return out;
}
// Mode T: payload is base64 JSON [[token ids],...]; returns unit text embeddings.
NSDictionary* textEmbeds(Ort::Session& s,const string& payload){
 auto data=[[NSData alloc]initWithBase64EncodedString:@(payload.c_str()) options:0];
 NSArray* rows=data?[NSJSONSerialization JSONObjectWithData:data options:0 error:nil]:nil;
 if(![rows isKindOfClass:[NSArray class]]||rows.count==0||rows.count>48)throw runtime_error("bad prompts");
 NSMutableArray* out=[NSMutableArray array];
 for(NSArray* row in rows){
  if(![row isKindOfClass:[NSArray class]])throw runtime_error("bad prompt");
  vector<int64_t> ids;
  for(NSNumber* n in row)ids.push_back(n.longLongValue);
  [out addObject:floats(encodeText(s,ids))];
 }
 return @{@"texts":out};
}
void detect(Ort::Session& s,CGImageRef im,NSMutableArray* boxes){
 auto out=predict(s,im,false);
 auto shape=out[0].GetTensorTypeAndShapeInfo().GetShape();
 if(shape.size()!=3||shape[2]!=80||out[1].GetTensorTypeAndShapeInfo().GetElementCount()!=shape[1]*4)throw runtime_error("detector shape");
 const auto logits=out[0].GetTensorData<float>(),b=out[1].GetTensorData<float>();
 for(int i=0;i<shape[1];++i){
  auto v=logits+i*80;int k=int(max_element(v,v+80)-v);
  float p=1.f/(1.f+expf(-v[k]));if(!(p>.125))continue;
  float x=mirror?1-b[4*i]:b[4*i],y=b[4*i+1],w=b[4*i+2],h=b[4*i+3];
  float l=max(x-w/2,0.f),t=max(y-h/2,0.f),r=min(x+w/2,1.f),d=min(y+h/2,1.f);
  if(l<r&&t<d)[boxes addObject:@{@"label":@(labels[k]),@"score":@(p),@"rect":@[@(l),@(t),@(r-l),@(d-t)]}];
 }
}
NSDictionary* similarities(Ort::Session& clip, CGImageRef im, const map<string,vector<float>>& texts) {
 auto vision=predict(clip,im,true);
 auto v=unit(vision[0]);
 NSMutableDictionary *scores=[NSMutableDictionary dictionary];
 for(auto& [key,text]:texts){
   float sim=0;
   for(int j=0;j<512;++j)sim+=text[j]*v[j];
   scores[@(key.c_str())]=@(sim);
 }
 return scores;
}
// Run only CLIP on a padded person crop and return prompt similarities. The crop
// itself never leaves this process. Bound compute on crowded scenes.
NSArray* personContexts(Ort::Session& clip, CGImageRef im, const map<string,vector<float>>& texts, NSArray* boxes) {
 NSMutableArray* regions=[NSMutableArray array];
 vector<CGRect> used;
 auto rank=[](NSDictionary* obj) {
   NSArray* b=obj[@"rect"];
   return [obj[@"score"] doubleValue]*[b[2] doubleValue]*[b[3] doubleValue];
 };
 NSArray* sorted=[boxes sortedArrayUsingComparator:^NSComparisonResult(NSDictionary* a, NSDictionary* b) {
    return rank(a)>rank(b)?NSOrderedAscending:rank(a)<rank(b)?NSOrderedDescending:NSOrderedSame;
 }];
 double W=CGImageGetWidth(im), H=CGImageGetHeight(im);
 for(NSDictionary* obj in sorted) {
   if(![obj[@"label"] isEqual:@"person"] || [obj[@"score"] doubleValue]<.35)continue;
   NSArray* b=obj[@"rect"];
   CGRect r=CGRectMake(W*[b[0] doubleValue],H*[b[1] doubleValue],W*[b[2] doubleValue],H*[b[3] doubleValue]);
   if(max(r.size.width,r.size.height)<36 || r.size.width*r.size.height < W*H*.002)continue;
   bool repeat=false;
   for(auto q:used){
     CGRect u=CGRectIntersection(r,q);
     if(!CGRectIsNull(u) && u.size.width*u.size.height > .72*r.size.width*r.size.height){repeat=true;break;}
   }
   if(repeat)continue;
   CGRect padded=CGRectIntersection(CGRectMake(0,0,W,H),CGRectInset(r,-.12*r.size.width,-.12*r.size.height));
   CGImageRef piece=CGImageCreateWithImageInRect(im,padded);
   if(!piece)continue;
   NSDictionary* concepts=nil;
   try {concepts=similarities(clip,piece,texts);} catch(...) { CGImageRelease(piece);throw; }
   CGImageRelease(piece);
   [regions addObject:@{@"rect":b,@"concepts":concepts}];
   used.push_back(r);
   if(used.size()>=6)break;
 }
 return regions;
}
// Mode E (#07/#09 appearance index): payload is a JSON rect list, a space, then
// the base64 JPEG. Returns one unit CLIP image embedding per normalized rect.
// Embeddings go only to the loopback server and the browser's local IndexedDB;
// nothing here is sent to any external service.
NSDictionary* cropEmbeds(Ort::Session& clip,CGImageRef im,NSArray* rects){
 if(![rects isKindOfClass:[NSArray class]]||rects.count==0||rects.count>24)throw runtime_error("bad rects");
 double W=CGImageGetWidth(im),H=CGImageGetHeight(im);
 NSMutableArray* out=[NSMutableArray array];
 for(NSArray* b in rects){
  if(![b isKindOfClass:[NSArray class]]||b.count!=4){[out addObject:@[]];continue;}
  CGRect r=CGRectIntersection(CGRectMake(0,0,W,H),CGRectMake(W*[b[0] doubleValue],H*[b[1] doubleValue],W*[b[2] doubleValue],H*[b[3] doubleValue]));
  if(CGRectIsNull(r)||r.size.width<8||r.size.height<8){[out addObject:@[]];continue;}
  CGImageRef piece=CGImageCreateWithImageInRect(im,CGRectIntegral(r));
  if(!piece){[out addObject:@[]];continue;}
  try{auto v=predict(clip,piece,true);[out addObject:floats(unit(v[0]))];}catch(...){CGImageRelease(piece);throw;}
  CGImageRelease(piece);
 }
 return @{@"embeds":out};
}
int main(){
 @autoreleasepool{
 try{
 auto rt=model(rtPath.c_str());auto clip=model(visionPath.c_str());auto text=model(textPath.c_str());auto texts=prompts(text);
 NSDictionary* engine=@{@"detector":base(rtPath),@"clip":base(visionPath)};
 string line;
 while(getline(cin,line)){
  @autoreleasepool{
   CGImageRef im=nullptr;
   try{
    if(line.size()<2)throw runtime_error("bad input");
    if(line[0]=='T'){
     auto json=[NSJSONSerialization dataWithJSONObject:textEmbeds(text,line.substr(1)) options:0 error:nil];
     cout.write((char*)json.bytes,json.length);cout<<endl;
     continue;
    }
    NSArray* rects=nil;size_t start=1;
    if(line[0]=='E'){
     auto gap=line.find(' ');
     if(gap==string::npos)throw runtime_error("bad input");
     rects=[NSJSONSerialization JSONObjectWithData:[@(line.substr(1,gap-1).c_str()) dataUsingEncoding:NSUTF8StringEncoding] options:0 error:nil];
     start=gap+1;
    }
    auto data=[[NSData alloc]initWithBase64EncodedString:@(line.c_str()+start) options:0];
    auto src=data?CGImageSourceCreateWithData((__bridge CFDataRef)data,nil):nullptr;
    if(src){im=CGImageSourceCreateImageAtIndex(src,0,nil);CFRelease(src);}
    if(!im)throw runtime_error("bad input");
    if(line[0]=='E'){
     auto json=[NSJSONSerialization dataWithJSONObject:cropEmbeds(clip,im,rects) options:0 error:nil];
     cout.write((char*)json.bytes,json.length);cout<<endl;
     CGImageRelease(im);im=nullptr;
     continue;
    }
    NSMutableArray *boxes=[NSMutableArray array];NSDictionary *scores=@{};
    detect(rt,im,boxes);
    NSMutableArray *other=[NSMutableArray array];
    if(string("026").find(line[0])!=string::npos){
      mirror=true;
      try{detect(rt,im,other);}catch(...){mirror=false;throw;}
      mirror=false;
    }
    if(string("0346789").find(line[0])!=string::npos){
     scores=similarities(clip,im,texts);
    }
    // #03 posture and #08 parcel cues need per-person prompt similarities.
    NSArray *regions=string("38").find(line[0])!=string::npos?personContexts(clip,im,texts,boxes):@[];
    auto json=[NSJSONSerialization dataWithJSONObject:@{@"objects":boxes,@"other":other,@"concepts":scores,@"regions":regions,@"engine":engine} options:0 error:nil];
    cout.write((char*)json.bytes,json.length);cout<<endl;
   } catch(const exception& e){cerr<<e.what()<<endl;cout<<"{\"error\":true}"<<endl;}
   if(im)CGImageRelease(im);
  }
 }
 }catch(const exception& e){cerr<<e.what()<<endl;return 1;}
 }
}
