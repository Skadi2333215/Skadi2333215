// The sky pass stores a display colour and a separate highlight weight in
// RGBA8. Blur only the highlights, at quarter resolution, before the geometry
// passes. This keeps the ship crisp and needs no floating-point extensions.
export function optics(gl){
  const vertex=`#version 300 es
    out vec2 uv;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`;
  function pass(fragment,units){
    const program=gl.createProgram();
    for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    for(const [name,id] of Object.entries(units))gl.uniform1i(gl.getUniformLocation(program,name),id);
    return ()=>{gl.useProgram(program);gl.drawArrays(gl.TRIANGLES,0,3)};
  }
  const extract=pass(`#version 300 es
    precision highp float;
    uniform highp sampler2D scene;
    in vec2 uv;
    out vec4 pixel;
    vec3 source(vec2 st){
      vec4 s=texture(scene,st);
      return s.rgb*s.rgb*s.a;
    }
    void main(){
      vec2 d=1./vec2(textureSize(scene,0));
      pixel=vec4(.25*(source(uv+d)+source(uv-d)+source(uv+vec2(d.x,-d.y))+source(uv+vec2(-d.x,d.y))),1.);
    }`,{scene:2});
  const composite=pass(`#version 300 es
    precision highp float;
    uniform highp sampler2D scene,depthMap,light;
    in vec2 uv;
    out vec4 pixel;
    vec3 spread(float level){
      vec2 a=vec2(.59,.32)*exp2(level)/vec2(textureSize(light,0));
      vec2 b=vec2(-a.y,a.x);
      return .25*(textureLod(light,uv+a,level).rgb+textureLod(light,uv-a,level).rgb+
                  textureLod(light,uv+b,level).rgb+textureLod(light,uv-b,level).rgb);
    }
    void main(){
      vec3 color=texelFetch(scene,ivec2(gl_FragCoord.xy),0).rgb;
      float bias=log2(max(1.,float(textureSize(light,0).x)/290.));
      vec3 fog=.16*spread(bias)+.105*spread(bias+1.85)+.072*spread(bias+3.7);
      color+=fog*(1.-color)/(sqrt(color*color+fog)+color+.075);
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
      pixel=vec4(color+(grain-.5)/255.,1.);
      gl_FragDepth=texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r;
    }`,{scene:2,depthMap:3,light:4});

  const target=gl.TEXTURE_2D,fb=gl.FRAMEBUFFER;
  const scene=gl.createFramebuffer(),light=gl.createFramebuffer();
  function attachment(unit,depth=false,mips=false){
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(target,texture);
    gl.texParameteri(target,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,depth?gl.NEAREST:mips?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,depth?gl.NEAREST:gl.LINEAR);
    gl.framebufferTexture2D(fb,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,target,texture,0);
    return (w,h)=>{
      gl.activeTexture(gl.TEXTURE0+unit);
      if(depth)gl.texImage2D(target,0,gl.DEPTH_COMPONENT24,w,h,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
      else gl.texImage2D(target,0,gl.RGBA8,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    };
  }
  gl.bindFramebuffer(fb,scene);
  const color=attachment(2),depth=attachment(3,true);
  gl.bindFramebuffer(fb,light);
  const glow=attachment(4,false,true);
  let width=0,height=0,sw,sh;
  return {
    begin(w,h){
      if(width!==w||height!==h){
        width=w;height=h;sw=Math.max(1,w>>2);sh=Math.max(1,h>>2);
        color(w,h);depth(w,h);glow(sw,sh);
      }
      gl.bindFramebuffer(fb,scene);gl.viewport(0,0,w,h);
    },
    finish(){
      gl.bindFramebuffer(fb,light);gl.viewport(0,0,sw,sh);
      extract();
      gl.bindFramebuffer(fb,null);gl.viewport(0,0,width,height);
      gl.activeTexture(gl.TEXTURE4);gl.generateMipmap(target);
      composite();
    }
  };
}
