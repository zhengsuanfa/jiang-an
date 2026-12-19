#import <Foundation/Foundation.h>
#import <CoreGraphics/CoreGraphics.h>
#import <ImageIO/ImageIO.h>
#include <onnxruntime_cxx_api.h>
#include <cmath>
#include <iostream>
#include <vector>
#include <map>
using namespace std;
using Tensor=Ort::Value;
const char* labels[]={"person","bicycle","car","motorcycle","airplane","bus","train","truck","boat","traffic light","fire hydrant","stop sign","parking meter","bench","bird","cat","dog","horse","sheep","cow","elephant","bear","zebra","giraffe","backpack","umbrella","handbag","tie","suitcase","frisbee","skis","snowboard","sports ball","kite","baseball bat","baseball glove","skateboard","surfboard","tennis racket","bottle","wine glass","cup","fork","knife","spoon","bowl","banana","apple","sandwich","orange","broccoli","carrot","hot dog","pizza","donut","cake","chair","couch","potted plant","bed","dining table","toilet","tv","laptop","mouse","remote","keyboard","cell phone","microwave","oven","toaster","sink","refrigerator","book","clock","vase","scissors","teddy bear","hair drier","toothbrush"};
Ort::Env env(ORT_LOGGING_LEVEL_ERROR,"offline");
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
map<string,vector<float>> prompts(){
 auto s=model("models/clip-text.onnx");
 NSDictionary *data=[NSJSONSerialization JSONObjectWithData:[NSData dataWithContentsOfFile:@".runtime/tokens.json"] options:0 error:nil];
 map<string,vector<float>> rows;
 for(NSString *key in data){
  vector<int64_t> ids;
  for(NSNumber *num in data[key])ids.push_back(num.longLongValue);
  int64_t shape[]={1,(int64_t)ids.size()};
  vector<int64_t> mask(ids.size(),1);
  const char *names[]={"input_ids","attention_mask"},*outs[]={"text_embeds"};
  Tensor ins[]={Tensor::CreateTensor<int64_t>(mem,ids.data(),ids.size(),shape,2),Tensor::CreateTensor<int64_t>(mem,mask.data(),mask.size(),shape,2)};
  auto output=s.Run(Ort::RunOptions{nullptr},names,ins,s.GetInputCount(),outs,1);
  rows[key.UTF8String]=unit(output[0]);
 }
 if(rows.empty())throw runtime_error("no prompts");
 return rows;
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
// Run only CLIP on a padded person crop. Never send out the crop, original
// embeddings or a persistent appearance ID. Bound compute on crowded scenes.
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
int main(){
 @autoreleasepool{
 try{
 auto rt=model("models/rt.onnx");auto clip=model("models/clip-vision.onnx");auto texts=prompts();
 string line;
 while(getline(cin,line)){
  @autoreleasepool{
   CGImageRef im=nullptr;
   try{
    auto data=[[NSData alloc]initWithBase64EncodedString:@(line.c_str()+1) options:0];
    auto src=data?CGImageSourceCreateWithData((__bridge CFDataRef)data,nil):nullptr;
    if(src){im=CGImageSourceCreateImageAtIndex(src,0,nil);CFRelease(src);}
    if(!im)throw runtime_error("bad input");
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
    NSArray *regions=line[0]=='3'?personContexts(clip,im,texts,boxes):@[];
    auto json=[NSJSONSerialization dataWithJSONObject:@{@"objects":boxes,@"other":other,@"concepts":scores,@"regions":regions} options:0 error:nil];
    cout.write((char*)json.bytes,json.length);cout<<endl;
   } catch(const exception& e){cerr<<e.what()<<endl;cout<<"{\"error\":true}"<<endl;}
   if(im)CGImageRelease(im);
  }
 }
 }catch(const exception& e){cerr<<e.what()<<endl;return 1;}
 }
}
