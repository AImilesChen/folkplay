/** Lossless transport: repeated meshes are stored once, then copied back to their
 * original offsets. Rapier receives exactly the existing versioned collider bytes. */
export function unpackCollision(buffer:ArrayBuffer):ArrayBuffer{
 const input=new Uint8Array(buffer),view=new DataView(buffer);
 if(input.length<8||String.fromCharCode(...input.subarray(0,4))!=='FPC1')throw new Error('Invalid collision pack');
 const length=view.getUint32(4,true);
 if(length>1024*1024||length>input.length-8)throw new Error('Invalid collision directory');
 const header=JSON.parse(new TextDecoder().decode(input.subarray(8,8+length))) as {bytes:number;segments:Array<{offset:number;source:number;length:number}>};
 if(!Number.isSafeInteger(header.bytes)||header.bytes<1||header.bytes>64*1024*1024||!Array.isArray(header.segments)||header.segments.length>128)throw new Error('Invalid collision size');
 const output=new Uint8Array(header.bytes),payload=input.subarray(8+length);let written=0;
 for(const part of header.segments){
  if(![part.offset,part.source,part.length].every(Number.isSafeInteger)||part.offset!==written||part.source<0||part.length<1||part.source+part.length>payload.length||part.offset+part.length>output.length)throw new Error('Invalid collision segment');
  output.set(payload.subarray(part.source,part.source+part.length),part.offset);written+=part.length;
 }
 if(written!==output.length)throw new Error('Incomplete collision pack');
 return output.buffer;
}
