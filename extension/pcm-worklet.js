class PcmTap extends AudioWorkletProcessor{
 constructor(options){
  super();
  const {channels,bits,rate}=options.processorOptions;
  this.channels=channels;
  this.bytes=bits/8;
  this.full=2**(bits-1);
  this.buf=new Uint8Array(Math.round(rate/5)*channels*this.bytes);
  this.offset=0;this.peak=0;this.finished=false;
  this.port.onmessage=e=>{
   if(e.data==='end'){this.finished=true;this.flush();this.port.postMessage('end')}
  };
 }
 flush(){
  if(!this.offset)return;
  const pcm=this.buf.slice(0,this.offset);
  this.port.postMessage({pcm,peak:this.peak},[pcm.buffer]);
  this.offset=0;this.peak=0;
 }
 add(value){
  const v=Math.max(-1,Math.min(1,value||0));
  this.peak=Math.max(this.peak,Math.abs(v));
  const x=Math.round(v*(v<0?this.full:this.full-1));
  this.buf[this.offset++]=x;
  this.buf[this.offset++]=x>>8;
  if(this.bytes>2)this.buf[this.offset++]=x>>16;
  if(this.bytes===4)this.buf[this.offset++]=x>>24;
 }
 process(inputs,outputs){
  if(this.finished)return false;
  const channels=inputs[0],n=outputs[0][0].length;
  const left=channels[0],right=channels[1]||left;
  for(let j=0;j<n;j++){
   if(this.channels===2){
    this.add(left?.[j]);this.add(right?.[j]);
   }else{
    let sum=0;
    for(let ch=0;ch<channels.length;ch++)sum+=channels[ch][j];
    this.add(sum/Math.max(channels.length,1));
   }
   if(this.offset===this.buf.length)this.flush();
  }
  return true;
 }
}
registerProcessor('pcm-tap',PcmTap);
