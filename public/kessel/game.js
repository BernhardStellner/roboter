import * as T from 'three';
const $=i=>document.getElementById(i),V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const R=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a),cl=(x,a=0,b=1)=>x<a?a:x>b?b:x,mix=(a,b,k)=>a+(b-a)*k,ss=(a,b,x)=>{x=cl((x-a)/(b-a));return x*x*(3-2*x)};
const TOUCH=matchMedia('(pointer:coarse)').matches;

/* ---------- Renderer ---------- */
const cv=$('c'),ren=new T.WebGLRenderer({canvas:cv,antialias:false,powerPreference:'high-performance'});
ren.shadowMap.enabled=true;ren.shadowMap.type=T.PCFSoftShadowMap;ren.info.autoReset=true;
const sc=new T.Scene(),FOG=new T.Color(.30,.285,.27);
sc.fog=new T.FogExp2(FOG,.0165);
const cam=new T.PerspectiveCamera(68,1,.05,360);cam.rotation.order='YXZ';sc.add(cam);
sc.add(new T.HemisphereLight(0xabbdce,0x898581,.83));
const sun=new T.DirectionalLight(0xffdfbc,3.15);sun.position.set(-34,34,-52);sun.target.position.set(0,0,-18);
sun.castShadow=true;sun.shadow.mapSize.set(3072,3072);sun.shadow.radius=2.2;
Object.assign(sun.shadow.camera,{left:-34,right:34,top:40,bottom:-36,near:1,far:150});sun.shadow.bias=-.0006;sun.shadow.normalBias=.06;
sc.add(sun,sun.target);
const PL=[0,1,2,3].map(()=>{const l=new T.PointLight(0xff8a3a,0,38,1.7);sc.add(l);return l});
let flash=[0,0],fi=0;

/* ---------- Modelle, Fototexturen (frei lizenziert, CC0) ---------- */
const PG={n:0,t:0};const prog=()=>{$('go').textContent='Lädt … '+Math.round(PG.n/PG.t*100)+' %'};
const track=p=>{PG.t++;return p.then(x=>{PG.n++;prog();return x})};
const TX={};const ldT=(n,srgb)=>track(new Promise((ok,no)=>new T.TextureLoader().load(n+'.jpg',t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;if(/^(de|ru|arm|gun|t34|p4|ju|p[acsg]\w\w)_/.test(n))t.flipY=false;if(srgb)t.colorSpace=T.SRGBColorSpace;TX[n]=t;ok()},undefined,()=>no(Error(n)))));
const ME={};let JO;
const AUD=['gunshot-1','gunshot-2','gunshot-3','gunshot-4','reload-2','breath-3','heartbeat-1','wind-4','crowd-1','scream-1','boom1','boom2','boom3','fern1','fern2','kanone','einsturz','mg','panzer_l','sirene',...'k1 k2 k3 k4 k5 k6 k7 l1 l2 h1 w1 w2 w3 z1 z2 z3 z4 b1 g1 g2 g3 g4 g5 g6 g7'.split(' ').map(x=>'s_'+x)],AB={};
await Promise.all([...['w1','w3','mud','snow','deb','met','gun','de','ru','arm','t34','p4','ju','pamm','pcan','pspa','pcra','pgre','hes','hol'].flatMap(n=>[ldT(n+'_d',true),ldT(n+'_n')]),ldT('gun_a'),
 ...AUD.map(n=>track(fetch(n+'.mp3').then(r=>r.arrayBuffer()).then(b=>AB[n]=b).catch(()=>{}))),
 track(fetch('modelle.bin').then(r=>{if(!r.ok)throw Error('modelle');return r.arrayBuffer()}).then(b=>{const n=new Uint32Array(b,0,1)[0],h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),o=4+n;JO=h.J;
  for(const k in h.m){const e=h.m[k],g=new T.BufferGeometry(),A=(q,C)=>new C(b.slice(o+q[0],o+q[0]+q[1]*C.BYTES_PER_ELEMENT));g.setAttribute('position',new T.BufferAttribute(A(e.p,Float32Array),3));g.setAttribute('uv',new T.BufferAttribute(A(e.u,Float32Array),2));g.setAttribute('normal',new T.BufferAttribute(A(e.n,Int8Array),4,true));g.setIndex(new T.BufferAttribute(A(e.i,Uint16Array),1));if(e.j){g.setAttribute('skinIndex',new T.BufferAttribute(A(e.j,Uint8Array),4));g.setAttribute('skinWeight',new T.BufferAttribute(A(e.w,Uint8Array),4,true))}ME[k]=g}}))]).catch(e=>{$('go').textContent='Laden fehlgeschlagen, bitte neu laden';throw e});

/* ---------- Texturen ---------- */
const hsh=(x,y,s)=>{let h=(x*374761393+y*668265263+s*1274126177)|0;h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967296};
function vn(x,y,p,s){const X=Math.floor(x),Y=Math.floor(y);let u=x-X,v=y-Y;u=u*u*(3-2*u);v=v*v*(3-2*v);const m=a=>((a%p)+p)%p;
 return mix(mix(hsh(m(X),m(Y),s),hsh(m(X+1),m(Y),s),u),mix(hsh(m(X),m(Y+1),s),hsh(m(X+1),m(Y+1),s),u),v)}
function fbm(u,v,p,o,s){let a=.5,t=0,n=0;for(let i=0;i<o;i++){t+=a*vn(u*p,v*p,p,s+i);n+=a;a*=.5;p*=2}return t/n}
function tex(n,f,srgb=true){const c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),d=g.createImageData(n,n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const r=f(x/n,y/n,x,y),i=(y*n+x)*4;d.data[i]=r[0]*255;d.data[i+1]=r[1]*255;d.data[i+2]=r[2]*255;d.data[i+3]=r[3]===undefined?255:r[3]*255}
 g.putImageData(d,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;if(srgb)t.colorSpace=T.SRGBColorSpace;return t}
const tN=tex(256,(u,v)=>[fbm(u,v,4,6,1),fbm(u,v,8,5,20),fbm(u,v,32,3,40)],false);
const TRI=`vec3 tw(vec3 n){vec3 w=pow(abs(n),vec3(4.));return w/(w.x+w.y+w.z);}vec3 t3(sampler2D t,vec3 p,vec3 w){return texture2D(t,p.zy).rgb*w.x+texture2D(t,p.xz).rgb*w.y+texture2D(t,p.xy).rgb*w.z;}
vec3 n3(sampler2D t,vec3 p,vec3 n,vec3 w){vec3 a=texture2D(t,p.zy).xyz*2.-1.,b=texture2D(t,p.xz).xyz*2.-1.,c=texture2D(t,p.xy).xyz*2.-1.;return vec3(0.,a.y,a.x)*w.x+vec3(b.x,0.,b.y)*w.y+vec3(c.x,c.y,0.)*w.z;}`;
const tFx=(()=>{const n=512,h=256;return tex(n,(u,v,x,y)=>{const qx=x>=h?1:0,qy=y>=h?1:0,a=(x%h)/h-.5,b=(y%h)/h-.5,r=Math.hypot(a,b)*2,w=fbm((x%h)/h,(y%h)/h,4,6,80+qx+qy*2);let A,k;
 if(!qx&&!qy){A=ss(1,.15,r+(w-.5)*1.1)*(.5+w*.7);k=.55+w*.75}else if(qx&&!qy){A=ss(.95,.1,r+(w-.5)*1.7);k=.35+w}
 else if(!qx){A=Math.pow(cl(1-r),2.2);k=1}else{const c=fbm((x%h)/h,(y%h)/h,14,3,95);A=ss(.46,.62,c+(.55-r)*.55)*ss(1,.8,r);k=.5+c*.7}
 A*=ss(1,.86,r);k=cl(k);return[k,k,k,cl(A)]},false)})();tFx.premultiplyAlpha=false;tFx.flipY=false;tFx.wrapS=tFx.wrapT=T.ClampToEdgeWrapping;

/* ---------- Boden ---------- */
const GX=121,GZ=273,X0=-30,Z0=-104,ST=.5,HT=new Float32Array(GX*GZ),pile=new Float32Array(60*140);
const n2=(x,z,f,s)=>fbm(x*f+31.7,z*f+57.3,1,1,s)*0+vn(x*f+400,z*f+400,4096,s);
function baseH(x,z){let h=(n2(x,z,.18,1)-.5)*.5+(n2(x,z,.7,2)-.5)*.2;const a=Math.abs(x);
 h+=ss(6.2,11,a)*(1.1*n2(x,z,.3,3)+.35);
 h+=Math.exp(-Math.pow((z+.1+(n2(x,0,.35,5)-.5)*.7)/.62,2))*(.9+.32*n2(x,z,1.1,6))*(1);
 if(z>.8)h=h*.45-.05;return h}
for(let j=0;j<GZ;j++)for(let i=0;i<GX;i++)HT[j*GX+i]=baseH(X0+i*ST,Z0+j*ST);
function H(x,z){const u=cl((x-X0)/ST,0,GX-1.01),v=cl((z-Z0)/ST,0,GZ-1.01),i=u|0,j=v|0,a=u-i,b=v-j,k=j*GX+i;return mix(mix(HT[k],HT[k+1],a),mix(HT[k+GX],HT[k+GX+1],a),b)}
const gG=new T.BufferGeometry(),gP=new Float32Array(GX*GZ*3),gN=new Float32Array(GX*GZ*3),gA=new Float32Array(GX*GZ*3),gI=[];
for(let j=0;j<GZ;j++)for(let i=0;i<GX;i++){const k=j*GX+i;if(i<GX-1&&j<GZ-1)gI.push(k,k+GX,k+1,k+1,k+GX,k+GX+1)}
function gUp(i0,i1,j0,j1){for(let j=Math.max(0,j0);j<=Math.min(GZ-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(GX-1,i1);i++){const k=j*GX+i;gP[k*3]=X0+i*ST;gP[k*3+1]=HT[k];gP[k*3+2]=Z0+j*ST;
 const l=HT[k-(i>0?1:0)],r=HT[k+(i<GX-1?1:0)],d=HT[k-(j>0?GX:0)],u=HT[k+(j<GZ-1?GX:0)],nx=l-r,nz=d-u,q=1/Math.hypot(nx,1,nz);gN[k*3]=nx*q;gN[k*3+1]=q;gN[k*3+2]=nz*q}}
for(let j=0;j<GZ;j++)for(let i=0;i<GX;i++){const x=X0+i*ST,z=Z0+j*ST,k=(j*GX+i)*3;gA[k]=cl(.62+(n2(x,z,.22,8)-.5)*1.1-ss(5,0,Math.abs(x))*.22-(z>.5?.15:0))}
gUp(0,GX,0,GZ);gG.setAttribute('position',new T.BufferAttribute(gP,3));gG.setAttribute('normal',new T.BufferAttribute(gN,3));gG.setAttribute('aG',new T.BufferAttribute(gA,3));gG.setIndex(gI);
const BUMP=`vec3 bmp(vec3 sp,vec3 n,float h,float hx,float hy){vec3 sx=dFdx(sp),sy=dFdy(sp);vec3 r1=cross(sy,n),r2=cross(n,sx);float d=dot(sx,r1);d*=float(gl_FrontFacing)*2.-1.;vec3 g=sign(d)*((hx-h)*r1+(hy-h)*r2);return normalize(abs(d)*n-g);}`;
const mG=new T.MeshStandardMaterial({roughness:.95});
mG.onBeforeCompile=s=>{Object.assign(s.uniforms,{tM:{value:TX.mud_d},tMn:{value:TX.mud_n},tS:{value:TX.snow_d},tSn:{value:TX.snow_n},tD:{value:TX.deb_d},tDn:{value:TX.deb_n},tN:{value:tN}});
 s.vertexShader='attribute vec3 aG;varying vec3 vG;varying vec2 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvG=aG;vW=position.xz;');
 s.fragmentShader='varying vec3 vG;varying vec2 vW;uniform sampler2D tM,tMn,tS,tSn,tD,tDn,tN;vec2 gn;float gw;\n'+s.fragmentShader
 .replace('#include <map_fragment>',`vec3 n=texture2D(tN,vW*.11).rgb,nn=texture2D(tN,vW*.83).rgb;vec2 u=vW*.42,ud=vW*.3+.4;
 vec3 m=texture2D(tM,u).rgb;float side=smoothstep(4.6,8.,abs(vW.x)+(n.g-.5)*5.);m=mix(m*vec3(.82,.76,.7),texture2D(tD,ud).rgb*.62,side);float hgt=dot(m,vec3(.6));
 float s=smoothstep(.44,.56,vG.x+(n.r-.5)*1.15+(nn.g-.5)*.45-hgt*.5+.08);gw=smoothstep(.5,.2,vG.x+(n.r-.5)*1.1)*(1.-side)*smoothstep(.56,.42,nn.r+(n.b-.5)*.3);
 // Interrupted tread marks, frozen ruts and dirty snow berms.
 float lane=abs(abs(vW.x+sin(vW.y*.19)*.36-.9)-1.21);
 float rut=(1.-smoothstep(.18,.31,lane+nn.r*.065))*smoothstep(1.,4.,-vW.y);
 float lug=smoothstep(.31,.43,abs(fract(vW.y*5.8+lane*.83)-.5))*(1.-smoothstep(.06,.19,fwidth(vW.y)));
 float wear=rut*(.54+.38*lug)*smoothstep(.16,.66,n.g+nn.r*.32);
 s*=1.-wear;gw=max(gw,.35*wear);
 vec3 c=mix(m,texture2D(tS,vW*.35).rgb*1.03,s);
 c*=1.-.32*wear;
 c*=.77+.23*smoothstep(.02,.42,abs(vW.y-.09));c=mix(c,vec3(.6,.57,.52)*c,smoothstep(.55,.3,nn.b)*.45*s);
 float b=smoothstep(.25,.8,vG.y+(nn.r-.5)*.7);c=mix(c,m*vec3(.24,.22,.2),b*.92);
 float d=smoothstep(.36,.62,vG.z+(nn.g-.5)*.8+(n.b-.5)*.25);c=mix(c,vec3(.15,.012,.008)*(.45+.8*nn.r),d*.86);gw=max(gw*.8,d*.75);
 gn=mix(mix(texture2D(tMn,u).xy,texture2D(tDn,ud).xy,side),texture2D(tSn,vW*.35).xy,s*.9)*2.-1.;diffuseColor.rgb=c*(1.-gw*.55);`)
 .replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(.95,.05,gw);')
 .replace('#include <normal_fragment_maps>','normal=normalize(normal+(viewMatrix*vec4(gn.x,0.,-gn.y,0.)).xyz*(1.2-1.14*gw));')};
const ground=new T.Mesh(gG,mG);ground.receiveShadow=true;ground.frustumCulled=false;sc.add(ground);
function dig(x,z,r,dp,burn=1){const i0=((x-r*2-X0)/ST)|0,i1=((x+r*2-X0)/ST+1)|0,j0=((z-r*2-Z0)/ST)|0,j1=((z+r*2-Z0)/ST+1)|0;
 for(let j=Math.max(0,j0);j<=Math.min(GZ-1,j1);j++)for(let i=Math.max(0,i0);i<=Math.min(GX-1,i1);i++){const px=X0+i*ST,pz=Z0+j*ST,d=Math.hypot(px-x,pz-z)/r,k=j*GX+i;
  if(d<2){const keep=pz<1.2&&pz>-1.2?.25:1;HT[k]+=(-dp*Math.exp(-d*d*2.2)+dp*.38*Math.exp(-Math.pow((d-1.15)*3,2)))*keep*(HT[k]<-.9?.2:1);gA[k*3+1]=Math.max(gA[k*3+1],burn*ss(1.9,.5,d));gA[k*3]*=1-.6*ss(2,.8,d)}}
 gUp(i0-1,i1+1,j0-1,j1+1);for(const a of['position','normal','aG'])gG.attributes[a].needsUpdate=true}
function stain(x,z,a){const i=Math.round((x-X0)/ST),j=Math.round((z-Z0)/ST);for(let q=-1;q<=1;q++)for(let p=-1;p<=1;p++){const k=((j+q)*GX+i+p)*3+2;if(k>0&&k<gA.length)gA[k]=Math.max(gA[k],a*(p||q?.55:1))}gG.attributes.aG.needsUpdate=true}

/* ---------- Himmel ---------- */
const sky=new T.Mesh(new T.SphereGeometry(300,32,20),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,fog:false,uniforms:{tN:{value:tN},t:{value:0},F:{value:FOG},fl:{value:0}},
 vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec3 d;uniform sampler2D tN;uniform float t,fl;uniform vec3 F;void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec2 u=n.xz/(y+.22);
 float a=texture2D(tN,u*.09+t*.0016).r,b=texture2D(tN,u*.23-t*.003).g,c=a*.65+b*.35;
 vec3 k=mix(vec3(.12,.125,.14),vec3(.36,.36,.375),smoothstep(.33,.68,c));
 float s=max(dot(n,normalize(vec3(-34.,34.,-52.))),0.);k+=vec3(1.,.72,.42)*(pow(s,14.)*.28+pow(s,90.)*.5)*smoothstep(.3,.7,c);
 float sm=smoothstep(.5,.75,texture2D(tN,vec2(atan(n.x,n.z)*.5,n.y*.7-t*.006)).r)*smoothstep(.6,.05,y);k=mix(k,vec3(.07,.062,.058),sm*.75);
 k=mix(F+vec3(.12,.045,0.)*smoothstep(.2,.9,-n.z),k,smoothstep(.0,.3,y));k+=vec3(.6,.35,.15)*fl*smoothstep(.4,.0,y);gl_FragColor=vec4(k,1.);}`}));
sky.frustumCulled=false;sky.renderOrder=-10;sc.add(sky);
/* Ferne Silhouetten */
for(let L=0;L<3;L++){const s=new T.Shape(),w=170,z=-112-L*22;s.moveTo(-w,-5);let x=-w;while(x<w){const h=R()<.25?R(2,5):R(9,20)+L*4,e=x+R(5,14);s.lineTo(x,h);let q=x;while(q<e){q+=R(.7,2.4);s.lineTo(q,h+R(-2.6,1.4))}x=e;s.lineTo(x,R(2,5));x+=R(1,5)}s.lineTo(w,-5);
 const c=FOG.clone().multiplyScalar(.5+L*.17);const m=new T.Mesh(new T.ShapeGeometry(s),new T.MeshBasicMaterial({color:c,fog:false}));m.position.z=z;sc.add(m)}

/* ---------- Häuser aus Bruchstücken ---------- */
const C=.7,JIT=`attribute vec3 aO;varying vec2 vW;varying float vU;varying vec3 vO;vec3 h3(vec3 p){p=floor(p*20.+.5);return fract(sin(vec3(dot(p,vec3(12.7,31.1,7.4)),dot(p,vec3(26.9,18.3,24.6)),dot(p,vec3(11.5,27.2,12.4))))*4375.5453)-.5;}\n`;
const JB=`vec3 q=aO+position;vec3 transformed=position+h3(q)*vec3(.155,.155,.155);vO=q;`;
function mWall(t){const m=new T.MeshStandardMaterial({roughness:.93});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tB:{value:TX.w1_d},tBn:{value:TX.w1_n},tP:{value:TX.w3_d},tPn:{value:TX.w3_n},tN:{value:tN},tint:{value:new T.Color(...t)}});
 s.vertexShader=JIT+'varying vec3 vA;\n'+s.vertexShader.replace('#include <begin_vertex>',JB+'vA=normal;vec3 an=abs(normal);vW=an.x>.5?q.zy:an.y>.5?q.xz:q.xy;vU=normalize((instanceMatrix*vec4(normal,0.)).xyz).y;');
 s.fragmentShader='varying vec2 vW;varying float vU;varying vec3 vO,vA;uniform sampler2D tB,tBn,tP,tPn,tN;uniform vec3 tint;float wm;\n'+s.fragmentShader
 .replace('#include <map_fragment>',`{vec3 n=texture2D(tN,vW*.045).rgb,d=texture2D(tN,vW*.31).rgb;vec3 b=texture2D(tB,vW*.38).rgb,p=texture2D(tP,vW*.27).rgb;
 wm=smoothstep(.45,.5,n.r+(d.g-.5)*.42+(dot(b,vec3(.33))-.3)*-.12);vec3 c=mix(b*vec3(.72,.66,.62),p*tint*1.05,wm);c*=1.-.55*smoothstep(.05,.0,abs(wm-.5)-.4)*(1.-abs(wm-.5));
 float so=smoothstep(.36,.62,texture2D(tN,vec2(vW.x*.09,vW.y*.028)).g);c*=mix(.3,1.,so);c*=mix(1.,.55,smoothstep(.45,.62,texture2D(tN,vec2(vW.x*.6,vW.y*.05)).b)*.7);
 float hl=smoothstep(.7,.74,texture2D(tN,vW*.83+n.rg*.6).g+(d.b-.5)*.1);c*=1.-hl*.6;
 float fl=mod(vW.y+.4,3.5);
 float ledge=1.-smoothstep(.025,.11,abs(fl-.59));
 float wash=smoothstep(.36,.77,texture2D(tN,vec2(vW.x*.96,vW.y*.063)).g);
 c*=1.-.27*ledge-.29*wash*(1.-smoothstep(.04,1.54,fl));
 c*=1.-.35*smoothstep(.1,.0,abs(fl-.3))*wm;c*=mix(.6,1.,smoothstep(-.2,2.2,vW.y));if(abs(vA.y)>.5)c*=.62;diffuseColor.rgb=c;
 float sn=smoothstep(.6,.9,vU)*smoothstep(.35,.55,texture2D(tN,vO.xz*.25).r+.12);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.63,.67),sn);}`)
 .replace('#include <normal_fragment_maps>','{vec2 g=mix(texture2D(tBn,vW*.38).xy,texture2D(tPn,vW*.27).xy,wm)*2.-1.;vec3 a=abs(vA);vec3 w=a.x>.5?vec3(0.,g.y,g.x):a.y>.5?vec3(g.x,0.,g.y):vec3(g.x,g.y,0.);normal=normalize(normal+(viewMatrix*vec4(w,0.)).xyz*1.1);}')};return m}
function mTri(t,sc=1,o={},sn=0){const m=new T.MeshStandardMaterial({roughness:.92,...o});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tD:{value:TX[t+'_d']},tDn:{value:TX[t+'_n']},tN:{value:tN}});
 s.vertexShader='varying vec3 vL,vLn;varying float vU;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vec3 es=vec3(1.),eo=vec3(0.);vec3 wn=normal;
 #ifdef USE_INSTANCING
 es=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));eo=fract(instanceMatrix[3].xzx*vec3(3.7,5.1,1.3));wn=mat3(instanceMatrix)*normal;
 #endif
 vL=position*es*${sc.toFixed(2)}+eo;vLn=normal;vU=normalize(wn).y;`);
 s.fragmentShader='varying vec3 vL,vLn;varying float vU;uniform mat3 normalMatrix;uniform sampler2D tD,tDn,tN;'+TRI+'\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec3 w3=tw(vLn);diffuseColor.rgb*=t3(tD,vL,w3)*(.55+.9*t3(tN,vL*.31,w3).r);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.63,.67),smoothstep(.55,.85,vU)*smoothstep(.42,.55,t3(tN,vL*.5,w3).g)*${sn.toFixed(2)});`)
 .replace('#include <normal_fragment_maps>','normal=normalize(normal+(normalMatrix*n3(tDn,vL,vLn,w3))*.9);')};m.customProgramCacheKey=()=>'tri'+sc+sn+t;return m}
function mRock(o,sc=.9,sn=.35){const m=new T.MeshStandardMaterial({roughness:.95,...o});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tB:{value:TX.w1_d},tBn:{value:TX.w1_n},tD:{value:TX.deb_d},tDn:{value:TX.deb_n}});
 s.vertexShader='varying vec3 vL,vLn;varying float vU,vS;'.concat('\n')+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
 vL=position*length(instanceMatrix[0].xyz)*${sc.toFixed(2)}+instanceMatrix[3].xyz*.0+vec3(fract(instanceMatrix[3].x*.37),fract(instanceMatrix[3].z*.71),0.);vLn=normal;vU=normalize((instanceMatrix*vec4(normal,0.)).xyz).y;vS=step(.5,fract(float(gl_InstanceID)*.618));`);
 s.fragmentShader='varying vec3 vL,vLn;varying float vU,vS;uniform sampler2D tB,tBn,tD,tDn;'+TRI+'\n'+s.fragmentShader
 .replace('#include <color_fragment>',`#include <color_fragment>
 vec3 w3=tw(vLn);diffuseColor.rgb*=mix(t3(tD,vL,w3)*1.0,t3(tB,vL,w3)*.85,vS);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.63,.67),smoothstep(.55,.9,vU)*${sn.toFixed(2)});`)
 .replace('#include <normal_fragment_maps>','vec3 q3=mix(n3(tDn,vL,vLn,w3),n3(tBn,vL,vLn,w3),vS);normal=normalize(normal+(viewMatrix*vec4(q3,0.)).xyz*.9);')};return m}
const mDepth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});mDepth.onBeforeCompile=s=>{s.vertexShader=JIT+s.vertexShader.replace('#include <begin_vertex>',JB)};
const B=[],dyn=[],M4=new T.Matrix4(),Q=new T.Quaternion(),ONE=V(1,1,1),fg=(()=>{const a=[];const bx=(w,h,x,y)=>{const g=new T.BoxGeometry(w,h,.07);g.translate(x,y,0);a.push(g)};bx(1.4,.07,0,.66);bx(.07,1.4,0,0);bx(.6,.06,-.35,.2);bx(.07,1.4,-.66,0);bx(.07,1.4,.66,0);bx(1.68,.125,0,-.725);bx(.32,.046,.16,.2);return merge(a)})(),mChar=new T.MeshStandardMaterial({color:0x514236,roughness:1});
function merge(gs,cols){const p=[],n=[],c=[];gs.forEach((g,i)=>{g=g.index?g.toNonIndexed():g;p.push(...g.attributes.position.array);n.push(...g.attributes.normal.array);if(cols){const k=cols[i];for(let q=0;q<g.attributes.position.count;q++)c.push(k.r,k.g,k.b)}});
 const o=new T.BufferGeometry();o.setAttribute('position',new T.Float32BufferAttribute(p,3));o.setAttribute('normal',new T.Float32BufferAttribute(n,3));if(cols)o.setAttribute('color',new T.Float32BufferAttribute(c,3));return o}
function house(x,z,nx,ny,nz,tint,sd,hole=.5){ /* x,z = kleinste Ecke */
 const map=new Map(),cells=[],fr=[],key=(a,b,c)=>a+b*64+c*4096;
 const top=(i,k)=>ny*(1-hole*Math.pow(vn(i*.21+sd,k*.21+sd*3,999,sd),1.3)*1.25)+vn(i*.9+sd,k*.9,999,sd+1)*2.6-1.2;
 for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){const ex=i==0||i==nx-1,ez=k==0||k==nz-1,tp=top(i,k);
  for(let j=0;j<ny;j++){if(j>tp)break;const f=j%5,along=ex?k:i;let on=false;
   if(ex||ez){const win=along%5;on=!((win==2||win==3)&&(f==2||f==3)&&along<(ex?nz:nx)-1);if(j<4&&win>1&&win<4&&along>5&&along<9&&j>0)on=false;
     if(on&&vn(along*.35+sd*7,j*.35,999,sd+5)>.83)on=false;if(!on&&win==2&&f==2&&hsh(along,j,sd)>.22&&j+1<tp)fr.push([i,j,k,ex])}
   else if(f==0&&j>0)on=vn(i*.3+sd,k*.3+j,999,sd+9)>.47;
   if(on){map.set(key(i,j,k),cells.length);cells.push({i,j,k,o:V(x+(i+.5)*C,(j+.5)*C-.4,z+(k+.5)*C),d:0})}}}
 const g=new T.BoxGeometry(C,C,C),me=new T.InstancedMesh(g,mWall(tint),cells.length),aO=new Float32Array(cells.length*3);
 cells.forEach((c,i)=>{me.setMatrixAt(i,M4.makeTranslation(c.o));c.o.toArray(aO,i*3)});g.setAttribute('aO',new T.InstancedBufferAttribute(aO,3));
 me.castShadow=me.receiveShadow=true;me.customDepthMaterial=mDepth;me.frustumCulled=false;sc.add(me);
 const fm=new T.InstancedMesh(fg,mChar,Math.max(1,fr.length));fr.forEach((f,i)=>{const e=f[3];Q.setFromAxisAngle(V(0,1,0),e?Math.PI/2:0);const p=V(x+(f[0]+.5+(e?0:.5))*C,(f[1]+1)*C-.4,z+(f[2]+.5+(e?.5:0))*C);fm.setMatrixAt(i,M4.compose(p,Q,ONE));f.b=map.get(key(f[0],f[1]-1,f[2]));f.id=i});fm.castShadow=true;fm.frustumCulled=false;sc.add(fm);
 const b={x,z,nx,ny,nz,map,cells,key,me,fr,fm,c:V(x+nx*C/2,ny*C/2,z+nz*C/2),r:Math.hypot(nx,ny,nz)*C/2};B.push(b);support(b,true);
 fm.count=fr.length;
 for(const f of fr)if(f.b===undefined||cells[f.b].d)fm.setMatrixAt(f.id,M4.makeScale(0,0,0));
 return b}
function loose(b,i,v,delay){const c=b.cells[i];if(c.d)return;c.d=1;b.map.delete(b.key(c.i,c.j,c.k));for(const f of b.fr)if(f.b===i){b.fm.setMatrixAt(f.id,M4.makeScale(0,0,0));b.fm.instanceMatrix.needsUpdate=true}
 b.me.setMatrixAt(i,M4.makeScale(0,0,0));b.me.instanceMatrix.needsUpdate=true;const big=R()<.8;for(let k=0;k<(big?1:2);k++){const q=(R()*5)|0,F=FR[q],id=F.n++%FRN;F.m.count=Math.min(FRN,F.n);const o=F.o[id];if(o)o.dead=1;const d={F,id,p:c.o.clone().add(V(R(-.15,.15),R(-.15,.15),R(-.15,.15))),v:k?v.clone().multiplyScalar(R(.7,1.2)):v,q:new T.Quaternion().setFromEuler(new T.Euler(R(6),R(6),R(6))),w:V(R(-3,3),R(-2,2),R(-3,3)),t:delay,s:1,sc:V(1,1,1).multiplyScalar(big?R(.75,1.25):R(.4,.7))};F.o[id]=d;F.m.setMatrixAt(id,M4.compose(d.p,d.q,d.sc));F.m.instanceMatrix.needsUpdate=true;dyn.push(d)}}
const FRN=430,FR=[0,1,2,3,4].map(q=>{const m=new T.InstancedMesh(ME['ck'+q],mRock({},.8,.0),FRN);m.count=0;m.castShadow=m.receiveShadow=true;m.frustumCulled=false;sc.add(m);return{m,n:0,o:[]}});
function support(b,init){const seen=new Uint8Array(b.cells.length),st=[];b.map.forEach(i=>{if(b.cells[i].j<1){seen[i]=1;st.push(i)}});
 while(st.length){const c=b.cells[st.pop()];for(const[a,d,e]of[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]]){const n=b.map.get(b.key(c.i+a,c.j+d,c.k+e));if(n!==undefined&&c.i+a>=0&&c.k+e>=0&&!seen[n]){seen[n]=1;st.push(n)}}}
 [...b.map.values()].forEach(i=>{if(seen[i])return;if(init){const c=b.cells[i];c.d=1;b.map.delete(b.key(c.i,c.j,c.k));b.me.setMatrixAt(i,M4.makeScale(0,0,0))}else loose(b,i,V(R(-.4,.4),0,R(-.4,.4)),R(.1,.5))})}
function shatter(p,r){for(const b of B){if(b.c.distanceTo(p)>b.r+r)continue;let n=0;for(const i of[...b.map.values()]){const c=b.cells[i],d=c.o.distanceTo(p)+R(-.5,.5);if(d<r){const v=c.o.clone().sub(p).normalize().multiplyScalar(R(3,10)*(1.3-d/r));v.y+=R(1,5);loose(b,i,v,0);n++}}if(n)support(b)}}
function collapse(b,z0,z1,dir){let zm=(z0+z1)/2;for(const i of[...b.map.values()]){const c=b.cells[i];if(c.o.z>z0+vn(c.j*.4,1,99,3)*2.5&&c.o.z<z1-vn(c.j*.4,5,99,4)*2.5){const dl=c.j*.045+Math.abs(c.o.z-zm)*.06+R(.12);loose(b,i,V(dir*R(.2,1.2)*(1+c.j*.13),-R(.5),R(-.6,.6)),dl)}}support(b);envQ=6;
 const x=b.x+(dir>0?b.nx*C:0);for(let k=0;k<5;k++)later(k*.35,()=>{for(let i=0;i<13;i++)dust(x+dir*R(-2,3),R(.3,2+k),R(z0,z1),dir*R(1,6),R(.4,2.6),R(-2,2),R(5,9.5))});
 snd.crumble(V(x,3,zm));trauma(.55)}
const RESTQ=[];
function dynUp(dt){const set=new Set();for(let n=dyn.length-1;n>=0;n--){const d=dyn[n];if(d.dead){dyn.splice(n,1);continue}if((d.t-=dt)>0)continue;d.v.y-=9.8*dt;d.p.addScaledVector(d.v,dt);Q.setFromAxisAngle(d.ax||(d.ax=d.w.clone().normalize()),d.w.length()*dt);d.q.premultiply(Q);
  const gx=cl(d.p.x+30,0,59)|0,gz=cl(d.p.z+104,0,139)|0,fl=H(d.p.x,d.p.z)+Math.min(2.2,pile[gz*60+gx])+.12;
  if(d.p.y<fl){d.p.y=fl;if(d.v.y<-3&&!d.h){d.h=1;d.v.y*=-.18;d.v.x*=.55;d.v.z*=.55;d.w.multiplyScalar(.6);if(R()<.13)dust(d.p.x,fl,d.p.z,R(-1,1),R(.4,1.4),R(-1,1),R(2,4))}else{d.s=0;if(d.p.z<.9||d.p.z>19)pile[gz*60+gx]+=.13}}
  d.F.m.setMatrixAt(d.id,M4.compose(d.p,d.q,d.sc));set.add(d.F.m);if(!d.s)dyn.splice(n,1)}
 set.forEach(m=>m.instanceMatrix.needsUpdate=true)}
const tA=[1.0,.86,.62],tB_=[.86,.84,.8],tC=[.95,.72,.6],tD=[.72,.78,.74];
const L1=house(-23.5,-9.8,19,20,29,tA,3,.45),L2=house(-23.5,-35.7,19,23,30,tB_,8,.5),L3=house(-23.5,-62.3,19,18,31,tC,12,.7),R1=house(10.5,-7.7,19,22,25,tD,17,.42),R2=house(10.5,-35,19,17,29,tC,23,.6),R3=house(10.5,-62.3,19,24,32,tA,28,.5);
house(-20.3,-96,58,28,12,tB_,33,.42);house(-23.5,16.1,60,14,8,tD,37,.6);

/* ---------- Trümmer, Balken, Laternen ---------- */
const tC1=new T.Color(),put=(m,i,x,y,z,s,c)=>{Q.setFromEuler(new T.Euler(R(6),R(6),R(6)));m.setMatrixAt(i,M4.compose(V(x,y,z),Q,s));if(c)m.setColorAt(i,c)};
function grime(o,sc_=1.6,k=.9){const m=new T.MeshStandardMaterial(o);m.onBeforeCompile=s=>{s.uniforms.tN={value:tN};s.vertexShader='varying vec3 vL,vLn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvL=position;vLn=abs(normal);');
 s.fragmentShader='varying vec3 vL,vLn;uniform sampler2D tN;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 {vec2 u=(vLn.x>.6?vL.zy:vLn.y>.6?vL.xz:vL.xy)*${sc_.toFixed(2)};vec3 a=texture2D(tN,u).rgb,b=texture2D(tN,u*4.7).rgb;diffuseColor.rgb*=mix(1.,.35+a.r*.85+(b.g-.5)*.9,${k.toFixed(2)});}`)};return m}
const rg=ME.ck1,RUBN=1900,rub=new T.InstancedMesh(ME.ck4,mRock({},1.1,.6),RUBN);for(let i=0;i<RUBN;i++){const near=i<760;let x,z;if(near){x=R(-10,10);z=R()<.72?R(-1.1,.75):R(1,9)}else if(i<1550){x=(R()<.5?-1:1)*(6+R(5)*R(.4,1));z=R(-85,14)}else{x=R(-8,8);z=R(-80,-2)}
 const s=near?(z>.8?R(.05,.16):R(.065,.246)):R(.085,.43)*(R()<.08?1.8:1);tC1.setScalar(R(.75,1.15));put(rub,i,x,H(x,z)+s*.1,z,V(s,s*R(.6,1),s*R(.7,1.3)),tC1)}
rub.castShadow=rub.receiveShadow=true;rub.frustumCulled=false;sc.add(rub);
const wd=new T.InstancedMesh(new T.BoxGeometry(.16,.2,3.4),mTri('hol',.55,{color:0x9a8876},.7),130);for(let i=0;i<130;i++){const s=R()<.5?-1:1,x=i<16?R(-9,9):s*R(6.5,11),z=i<16?R(-1.3,-.4):R(-80,12);Q.setFromEuler(i<16?new T.Euler(R(-.12,.12),1.57+R(-.5,.5),R(-.3,.3)):new T.Euler(R(-.7,.7),R(6),R(-.3,.3)));wd.setMatrixAt(i,M4.compose(V(x,H(x,z)+(i<16?.03:.2),z),Q,i<16?V(R(.5,.8),R(.35,.6),R(.25,.5)):V(R(.6,1.4),R(.6,1.2),R(.3,1.2))))}wd.castShadow=true;wd.receiveShadow=true;wd.frustumCulled=false;sc.add(wd);
const mSteel=mTri('met',.6,{color:0x8a8078,roughness:.62,metalness:.35});
function add(g,m,x,y,z,rx=0,ry=0,rz=0,p=sc){const o=new T.Mesh(g,m);o.position.set(x,y,z);o.rotation.set(rx,ry,rz);o.castShadow=o.receiveShadow=true;p.add(o);return o}
for(const[x,z,l]of[[-6.6,-7,.12],[6.8,-19,-.5],[-6.8,-31,.25],[6.7,-44,.1]]){const g=add(new T.CylinderGeometry(.06,.11,5.6,8),mSteel,x,H(x,z)+2.6,z,l*.4,0,l);add(new T.CylinderGeometry(.04,.04,1.1,6),mSteel,x<0?.5:-.5,2.7,0,0,0,1.35,g)}
for(const[x,z]of[[-3.6,-15],[2.4,-22],[5.2,-13],[-1,-33]]){const o=new T.Group();for(const r of[[.8,0,.6],[-.8,.3,.6],[0,.8,1.6]])add(new T.BoxGeometry(.14,2.3,.14),mSteel,0,0,0,...r,o);o.position.set(x,H(x,z)+.65,z);sc.add(o)}
// Burned streetcar. Millimetre coordinates and baked sky occlusion from Blender.
let tram=null;
if(typeof DecompressionStream!=='undefined'){
 const data=Uint8Array.from(atob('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'),c=>c.charCodeAt(0));
 const bytes=new DataView(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
 const pos=[],rgb=[],tint=new T.Color();
 for(let i=0;i<bytes.byteLength;i+=9){
  pos.push(bytes.getInt16(i,true)*.001,bytes.getInt16(i+2,true)*.001,bytes.getInt16(i+4,true)*.001);
  tint.setRGB(bytes.getUint8(i+6)/255,bytes.getUint8(i+7)/255,bytes.getUint8(i+8)/255,T.SRGBColorSpace);
  rgb.push(tint.r,tint.g,tint.b);
 }
 const shell=new T.BufferGeometry();
 shell.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 shell.setAttribute('color',new T.Float32BufferAttribute(rgb,3));shell.computeVertexNormals();
 tram=add(shell,grime({vertexColors:true,roughness:.82},.67,1),-6.55,-.19,-14,.045,.36,-.145);
}
// Overhead lines and torn service cables
{
 const wires=[];
 function line(a,b,sag,r){
  const u=V(...a),v=V(...b),mid=u.clone().lerp(v,.5);mid.y-=sag*2;
  wires.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(u,mid,v),20,r,5,false));
 }
 line([-6.93,5.25,-6.87],[-7.49,5.18,-30.73],.95,.019);
 line([-6.93,5.25,-6.87],[8.14,4.94,-19.49],1.28,.018);
 line([8.14,4.94,-19.49],[6.42,5.35,-43.89],2.2,.024);
 line([-7.49,5.18,-30.73],[6.42,5.35,-43.89],1.1,.022);
 line([-6.93,5.25,-6.87],[-6.02,4.23,-14.5],1.2,.014);
 line([8.14,4.94,-19.49],[5.3,.01,-15],1.8,.019);
 add(merge(wires),new T.MeshStandardMaterial({color:0x252326}),0,0,0).castShadow=false;
}
// Scattered broken masonry concentrated along debris fans
{
 const groups=[[],[],[]];
 for(let i=0;i<115;i++){
  const cx=R(-9.8,9.8),cz=i<46?R(-1.6,1.3):R(-24,-2);
  for(let k=0;k<14;k++){
   const x=cx+R(-1,1)*R(.18,1.3),z=cz+R(-.68,.68);
   const s=k<3?R(.65,1.22):R(.12,.59);
   const q=new T.Quaternion().setFromEuler(new T.Euler(R(-.38,.38),R(6),R(-.36,.36)));
   groups[i%3].push(new T.Matrix4().compose(V(x,H(x,z)+.021*s,z),q,V(.249*s,.084*s,.126*s)));
  }
 }
 groups.forEach((g,j)=>{
  const geo=new T.BoxGeometry(1,1,1,3,2,2),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
   const v=V().fromBufferAttribute(p,i),d=Math.abs(v.x)+Math.abs(v.y)+Math.abs(v.z);
   if(d>1.1)v.multiplyScalar(.84+.11*Math.sin(13*v.x+32*v.z+17*v.y+j));
   if(j===1&&v.x>.1)v.x-=.22+.24*v.z;
   p.setXYZ(i,v.x,v.y,v.z);
  }
  geo.computeVertexNormals();
  const o=new T.InstancedMesh(geo,mTri(j===2?'deb':'w1',1.8,{color:[0xb28872,0xc0a897,0x97918c][j]},.24),g.length);
  g.forEach((m,i)=>o.setMatrixAt(i,m));o.receiveShadow=true;sc.add(o);
 });
}
// Tightly packed hessian sacks. Pinched end folds, rolled seam and compressed base.
{
 const bags=[];
 for(const cx of [-6.2,-1.9,3.4,7.3])for(let row=0;row<2;row++)for(let k=0;k<7-row;k++){
  const x=cx-1.5+k*.5+row*.25,z=.08+R(-.04,.04);
  const a=H(x-.24,z),b=H(x+.24,z);
  bags.push([x,(a+b)*.25+H(x,z)*.5+.045+row*.142,z,Math.atan2(b-a,.48),row]);
 }
 const g=new T.SphereGeometry(1,40,26),p=g.attributes.position,col=[];
 const fold=x=>Math.sign(x)*Math.pow(Math.abs(x),.65);
 for(let i=0;i<p.count;i++){
  const x=fold(p.getX(i)),y=fold(p.getY(i)),z=fold(p.getZ(i)),edge=ss(.49,1,Math.abs(x));
  const seam=Math.exp(-y*y*90),pleats=Math.sin(z*23+4*x+2*y)*edge;
  const crease=Math.sin(23*x+6*z+3*y)*ss(.35,.91,Math.abs(z));
  const h=y*(1-.74*edge)+.092*pleats+.042*crease-.18*(1-x*x)*(1-z*z)+.045*Math.sin(x*7+z*4);
  p.setXYZ(i,.318*x*(1+.045*seam),.102*Math.max(-.84,h),.196*z*(1-.09*edge+.065*seam+.04*crease));
  const oc=(.65+.35*ss(-.65,.45,y))*(1-.3*edge)*(1+.18*seam+.1*pleats);
  col.push(oc,oc,oc);
 }
 g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.computeVertexNormals();
 const mat=mTri('hes',.86,{vertexColors:true,color:0xb5ab93},.51);
 const clothShader=mat.onBeforeCompile;
 mat.onBeforeCompile=s=>{
  clothShader(s);
  s.fragmentShader=s.fragmentShader.replace('#include <roughnessmap_fragment>',`
   vec2 weave=vec2(vL.x,vL.y+vL.z);
   vec3 mud=texture2D(tN,weave*1.65).rgb;
   float wet=smoothstep(.43,.64,mud.g-.068*vLn.y);
   diffuseColor.rgb*=mix(vec3(.64,.59,.52),vec3(1.05),wet);
   diffuseColor.rgb*=.78+.44*texture2D(tN,weave*4.).b;
   #include <roughnessmap_fragment>
  `);
 };
 const m=new T.InstancedMesh(g,mat,bags.length);
 bags.forEach(([x,y,z,rz,row],i)=>{
  Q.setFromEuler(new T.Euler(R(-.11,.11),R(-.24,.24),rz+R(-.07,.07)));
  m.setMatrixAt(i,M4.compose(V(x,y,z),Q,V(R(.95,1.06),R(.94,1.08),R(.96,1.1))));
  m.setColorAt(i,new T.Color().setScalar(R(.74,1.08)*(row?1:.75)));
 });
 m.castShadow=m.receiveShadow=true;sc.add(m);
}
const mPr=(n,m=.1,ro=.75)=>new T.MeshStandardMaterial({map:TX[n+'_d'],normalMap:TX[n+'_n'],roughness:ro,metalness:m});
{const pr=(n,x,z,ry,rx=0,rz=0,dy=0,sc_=1,m)=>{const o=add(ME[n],m||(PM[n]??=mPr(n,n=='pamm'||n=='pcan'?.45:.05,.62)),x,H(x,z)+dy,z,rx,ry,rz);o.scale.setScalar(sc_)},PM={};
 pr('pcra',-3.4,2.6,.35);pr('pcra',-3.25,2.55,.9,0,0,.45);pr('pcra',5.9,3.1,1.2);pr('pamm',.75,1.05,.4);pr('pamm',-1.05,1.3,2.1);pr('pamm',.95,1.45,1.3,0,1.5,.08);pr('pamm',3.4,1.2,.2);pr('pamm',-5.6,1.35,1);pr('pcan',-3.9,3.3,.5);pr('pcan',5.2,2.7,2.2,0,1.45,.1);pr('pcan',6.6,3.3,.1);pr('pspa',1.75,.75,.4,-.35,.12,-.05);pr('pgre',.55,.98,.8,1.5,0,.06);pr('pgre',.45,1.02,1.2,1.5,0,.06)}
/* ---------- Partikel ---------- */
const PN=1500,P=[],free=[];{for(let i=0;i<PN;i++){P.push({on:0});free.push(PN-1-i)}}
const pg=new T.InstancedBufferGeometry();pg.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));pg.setIndex([0,1,2,0,2,3]);
const aP=new T.InstancedBufferAttribute(new Float32Array(PN*3),3),aQ=new T.InstancedBufferAttribute(new Float32Array(PN*4),4),aC=new T.InstancedBufferAttribute(new Float32Array(PN*4),4);for(const a of[aP,aQ,aC])a.setUsage(T.DynamicDrawUsage);pg.setAttribute('iP',aP);pg.setAttribute('iQ',aQ);pg.setAttribute('iC',aC);
const pm=new T.Mesh(pg,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,uniforms:{m:{value:tFx},F:{value:FOG}},
 vertexShader:`attribute vec3 iP;attribute vec4 iQ,iC;varying vec2 u;varying vec4 c;varying float ad,f,tp,nr,gh;void main(){float a=iQ.y,s=sin(a),k=cos(a);vec2 q=mat2(k,s,-s,k)*position.xy;vec4 v=viewMatrix*vec4(iP,1.);v.xy+=q*iQ.x;float t=mod(iQ.z,10.);ad=floor(iQ.z/10.)/10.;u=(position.xy*.49+.5+vec2(mod(t,2.),floor(t/2.)))*.5;c=iC;tp=q.y;gh=iP.y+q.y*iQ.x-iQ.w;float d=-v.z;f=exp(-d*d*.0165*.0165);nr=smoothstep(.3,2.2,d);gl_Position=projectionMatrix*v;}`,
 fragmentShader:`uniform sampler2D m;uniform vec3 F;varying vec2 u;varying vec4 c;varying float ad,f,tp,nr,gh;void main(){vec4 t=texture2D(m,u);float a=t.a*c.a*nr*mix(smoothstep(-.05,.9,gh),1.,step(.05,ad));vec3 k=c.rgb*t.r*mix(.78+.42*tp,1.,ad);k=mix(F,k,mix(f,1.,ad*.6));gl_FragColor=vec4(k*a,a*(1.-ad));}`}));
pm.frustumCulled=false;pm.renderOrder=5;sc.add(pm);
function sp(x,y,z,vx,vy,vz,life,s0,s1,c,a,o={}){const i=free.pop();if(i===undefined)return;Object.assign(P[i],{on:1,x,y,z,vx,vy,vz,l:life,L:life,s0,s1,r:R(6.28),vr:R(-.5,.5),cr:c[0],cg:c[1],cb:c[2],a,t:0,ad:0,g:0,dr:1,fi:.08},o)}
const order=[];
function pUp(dt){order.length=0;const cp=cam.position;for(let i=0;i<PN;i++){const p=P[i];if(!p.on)continue;if((p.l-=dt)<=0){p.on=0;free.push(i);continue}const k=Math.exp(-p.dr*dt);p.vx*=k;p.vz*=k;p.vy=p.vy*k-p.g*dt;p.x+=(p.vx+.35)*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.r+=p.vr*dt;if(p.g>2&&p.y<H(p.x,p.z)-.4)p.l=Math.min(p.l,.12);p.d=(p.x-cp.x)**2+(p.y-cp.y)**2+(p.z-cp.z)**2;order.push(p)}
 order.sort((a,b)=>b.d-a.d);const A=aP.array,D=aQ.array,E=aC.array;order.forEach((p,i)=>{const k=1-p.l/p.L;A[i*3]=p.x;A[i*3+1]=p.y;A[i*3+2]=p.z;D[i*4]=mix(p.s0,p.s1,1-(1-k)*(1-k));D[i*4+1]=p.r;D[i*4+2]=p.t+Math.round(p.ad*10)*10;D[i*4+3]=H(p.x,p.z);E[i*4]=p.cr;E[i*4+1]=p.cg;E[i*4+2]=p.cb;E[i*4+3]=p.a*ss(0,p.fi,k)*(1-ss(.45,1,k))});
 pg.instanceCount=order.length;aP.needsUpdate=aQ.needsUpdate=aC.needsUpdate=true}
const dust=(x,y,z,vx,vy,vz,s)=>{const k=R(.75,1.1);sp(x,y,z,vx,vy,vz,R(5,11),s*.3,s,[.33*k,.30*k,.265*k],R(.4,.7),{dr:.8})};
/* fliegende Brocken */
const DN=420,DB=[];let di=0;const dm=new T.InstancedMesh(ME.ck2,mRock({color:0x8a7a6c},1.2,0),DN);for(let i=0;i<DN;i++){DB.push({on:0});dm.setMatrixAt(i,M4.makeScale(0,0,0))}dm.frustumCulled=false;dm.castShadow=true;sc.add(dm);
function chunk(x,y,z,vx,vy,vz,s){const i=di++%DN;DB[i]={on:1,p:V(x,y,z),v:V(vx,vy,vz),r:V(R(6),R(6),R(6)),w:V(R(-9,9),R(-9,9),R(-9,9)),s}}
const EU=new T.Euler();
function chUp(dt){let any=0;DB.forEach((d,i)=>{if(!d.on)return;any=1;d.v.y-=9.8*dt;d.p.addScaledVector(d.v,dt);d.r.addScaledVector(d.w,dt);const h=H(d.p.x,d.p.z)+d.s*.15;if(d.p.y<h){d.p.y=h;if(d.v.y<-2.5){d.v.multiplyScalar(.4);d.v.y*=-.6;d.w.multiplyScalar(.4)}else d.on=0}dm.setMatrixAt(i,M4.compose(d.p,Q.setFromEuler(EU.setFromVector3(d.r)),V(d.s,d.s*.8,d.s)))});if(any)dm.instanceMatrix.needsUpdate=true}
/* Schnee und Asche */
const SN=1700,sg=new T.BufferGeometry();{const a=new Float32Array(SN*3),b=new Float32Array(SN);for(let i=0;i<SN;i++){a[i*3]=R(26);a[i*3+1]=R(14);a[i*3+2]=R(26);b[i]=R()}sg.setAttribute('position',new T.BufferAttribute(a,3));sg.setAttribute('s',new T.BufferAttribute(b,1))}
const snow=new T.Points(sg,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{t:{value:0},c:{value:V()},px:{value:1}},vertexShader:'attribute float s;uniform float t,px;uniform vec3 c;varying float a,k;void main(){vec3 b=vec3(26.,14.,26.);vec3 p=position+vec3(t*(1.1+s)+sin(t*.7+s*40.)*.6,-t*(.7+s*.9),t*.6+cos(t*.5+s*30.)*.5);p=mod(p-c+b*.5,b)-b*.5+c;vec4 v=viewMatrix*vec4(p,1.);k=step(.72,s);gl_PointSize=px*(1.9+s*5.2)/max(-v.z,.6);gl_PointSize=min(gl_PointSize,px*1.52);a=smoothstep(1.2,2.8,-v.z)*smoothstep(13.,6.,-v.z);gl_Position=projectionMatrix*v;}',fragmentShader:'varying float a,k;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(mix(vec3(.75,.78,.82),vec3(.06,.05,.045),k),a*.62*(1.-smoothstep(.15,.5,r)));}'}));snow.frustumCulled=false;snow.renderOrder=6;sc.add(snow);
/* Leuchtspuren */
const TR=[];for(let i=0;i<14;i++){const g=new T.CylinderGeometry(.012,.02,1,5);g.rotateX(Math.PI/2);const m=new T.Mesh(g,new T.MeshBasicMaterial({color:new T.Color(5,2.6,1),fog:false}));m.visible=false;sc.add(m);TR.push({m,l:0})}let tri=0;
function tracer(a,b){const t=TR[tri++%14],d=b.clone().sub(a),L=d.length();t.d=d.normalize();t.p=a.clone();t.L=L;t.l=L/240;t.m.scale.z=5;t.m.visible=true;t.m.lookAt(t.p.clone().add(t.d));t.m.position.copy(a);t.m.lookAt(a.clone().add(t.d))}
function trUp(dt){for(const t of TR)if(t.m.visible){t.l-=dt;t.p.addScaledVector(t.d,240*dt);t.m.position.copy(t.p);if(t.l<=0)t.m.visible=false}}

/* ---------- Klang ---------- */
const snd=(()=>{let A,bus,amb,lp,wet,ring,nb,br,vol,eng={};const o={},SB={};const play=(n,t,g,rate,out,off=0,lpf)=>{const b=SB[n];if(!b)return 0;const s=A.createBufferSource();s.buffer=b;s.playbackRate.value=rate;const G=A.createGain();G.gain.value=g;let x=s;if(lpf){const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=lpf;s.connect(f);x=f}x.connect(G);G.connect(out);s.start(t,off);return s};const GS=()=>'gunshot-'+(1+(R()*4|0));
 const pan=(p)=>{const d=p.clone().sub(cam.position),l=d.length(),a=Math.atan2(d.x,-d.z)+pl.yaw;return{l,p:cl(Math.sin(a)*Math.min(1,l/4),-1,1)}};
 function chain(g,p,w=.3){const G=A.createGain();G.gain.value=g;const S=A.createStereoPanner();S.pan.value=p;G.connect(S);S.connect(bus);if(w){const W=A.createGain();W.gain.value=w;S.connect(W);W.connect(wet)}return G}
 function noise(t,d,f0,f1,g,out,type='lowpass',q=.7,buf){const s=A.createBufferSource();s.buffer=buf||nb;s.loop=true;const f=A.createBiquadFilter();f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+d);const e=A.createGain();e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(g,t+.004);e.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(f);f.connect(e);e.connect(out);s.start(t,R(1.5));s.stop(t+d+.05);return e}
 function tone(t,d,f0,f1,g,out,type='sine',at=.005){const s=A.createOscillator();s.type=type;s.frequency.setValueAtTime(f0,t);s.frequency.exponentialRampToValueAtTime(f1,t+d);const e=A.createGain();e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(g,t+at);e.gain.exponentialRampToValueAtTime(.0008,t+d);s.connect(e);e.connect(out);s.start(t);s.stop(t+d+.05);return s}
 o.init=()=>{if(A){A.resume();return}try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}A=new(window.AudioContext||window.webkitAudioContext)();A.resume();const sr=A.sampleRate;
  nb=A.createBuffer(1,sr*2,sr);br=A.createBuffer(1,sr*3,sr);let d=nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=R(-1,1);d=br.getChannelData(0);let l=0;for(let i=0;i<d.length;i++){l=(l+R(-1,1)*.02)/1.02;d[i]=l*3.5}
  bus=A.createGain();amb=A.createGain();lp=A.createBiquadFilter();lp.type='lowpass';lp.frequency.value=18000;const c=A.createDynamicsCompressor();c.threshold.value=-16;c.ratio.value=7;c.attack.value=.002;c.release.value=.22;vol=A.createGain();vol.gain.value=.85;bus.connect(amb);amb.connect(lp);lp.connect(c);c.connect(vol);vol.connect(A.destination);
  const ir=A.createBuffer(2,sr*2.8,sr);for(let k=0;k<2;k++){const q=ir.getChannelData(k);for(let i=0;i<q.length;i++){const t=i/sr;q[i]=R(-1,1)*Math.exp(-t*2.3)*(t<.03?.2:1)+(Math.abs(t-.19-k*.03)<.012?R(-1,1)*.8:0)}}wet=A.createConvolver();wet.buffer=ir;const wl=A.createBiquadFilter();wl.type='lowpass';wl.frequency.value=2400;wet.connect(wl);wl.connect(amb);
  for(const n in AB)A.decodeAudioData(AB[n].slice(0)).then(b=>{SB[n]=b;if(n=='wind-4'){const s=A.createBufferSource();s.buffer=b;s.loop=true;const g=A.createGain();g.gain.value=.5;s.connect(g);g.connect(bus);s.start()}}).catch(()=>{});
  ring=A.createGain();ring.gain.value=0;for(const f of[4180,5230]){const s=A.createOscillator();s.frequency.value=f;const g=A.createGain();g.gain.value=.5;s.connect(g);g.connect(ring);s.start()}ring.connect(vol);
  const loop=(b,f,g,type='lowpass',q=.6)=>{const s=A.createBufferSource();s.buffer=b;s.loop=true;const F=A.createBiquadFilter();F.type=type;F.frequency.value=f;F.Q.value=q;const G=A.createGain();G.gain.value=g;s.connect(F);F.connect(G);G.connect(bus);s.start(0,R(1));return{G,F}};
  o.wind=loop(br,420,.3,'bandpass',.8);loop(br,90,.55);o.fire=loop(nb,1500,.012,'bandpass',.5);
  for(const k of['a','b']){const G=A.createGain();G.gain.value=0;const S=A.createStereoPanner(),F=A.createBiquadFilter();F.type='lowpass';F.frequency.value=2000;G.connect(F);F.connect(S);S.connect(bus);const W=A.createGain();W.gain.value=.25;S.connect(W);W.connect(wet);eng[k]={G,S,F,go(){const s=A.createBufferSource();s.buffer=SB.panzer_l;s.loop=true;s.loopStart=.04;s.loopEnd=SB.panzer_l.duration-.06;s.playbackRate.value=k=='a'?1:.88;s.connect(G);s.start();this.s=s}}}};
 o.boom=(p,s=1)=>{if(!A)return;const{l,p:a}=pan(p),t=A.currentTime+Math.min(1.2,l/340),n=l<34?'boom'+(1+(R()*3|0)):'fern'+(1+(R()*2|0)),O=chain(Math.min(1.5,s*(l<34?17/(l+6):14/(l*.35+8))),a,l<34?.28:.5);if(!play(n,t,1.25,R(.86,1.12)/Math.sqrt(s),O,0,l<34?cl(26000/(l*.1+1),2200,15000):cl(60000/l,500,1800)))noise(t,1.4,3000,60,1.6,O);if(l<16)duck(.45,.9)};
 o.kan=p=>{if(!A)return;const{l,p:a}=pan(p),O=chain(Math.min(1.4,22/(l+10)),a,.5);play('kanone',A.currentTime+l/340,1.5,R(.94,1.05),O,0,cl(40000/(l*.2+1),1500,14000))};
 const duck=(v,d)=>{const t=A.currentTime;amb.gain.cancelScheduledValues(t);amb.gain.setTargetAtTime(v,t,.02);amb.gain.setTargetAtTime(1,t+d,.5)};
 o.speak=(k,p,near)=>{if(!A||!SB['s_'+k])return false;const{l,p:a}=p?pan(p):{l:0,p:0},O=A.createGain(),S=A.createStereoPanner(),W=A.createGain();O.gain.value=near?1.15:cl(6/(l+3.5),.22,1.15);S.pan.value=a*.75;W.gain.value=near?.1:cl(.14+l*.02,0,.55);O.connect(S);S.connect(lp);S.connect(W);W.connect(wet);play('s_'+k,A.currentTime,1.1,1,O,0,near?0:cl(24000/(l*.1+1),2200,15000));if(l<14)duck(near?.38:.6,SB['s_'+k].duration);return true};
 o.shot=(p,own)=>{if(!A)return;const{l,p:a}=pan(p),t=A.currentTime+(own?0:Math.min(.4,l/340)),k=own?1:Math.min(.7,6/(l+5)),O=chain(k,a,.5);const ok=play(own?'gunshot-1':GS(),t,own?2:1.9,own?R(.94,1):R(.85,1.1),O,0,own?0:cl(22000/(l*.1+1),900,14000));if(!ok){noise(t,.05,12000,3000,own?1.4:1,O,'highpass',.5);noise(t,.24,own?5200:2600,180,1.4,O)}tone(t,.13,190,48,own?1.1:.3,O)};
 o.mg=(p,n,rate,g=1)=>{if(!A)return;{const{l,p:a}=pan(p);if(n>5&&play('mg',A.currentTime+Math.min(.3,l/340),1.2,R(.94,1.06),chain(g*Math.min(.9,10/(l+7)),a,.45),0,cl(24000/(l*.12+1),900,12000)))return}const{l,p:a}=pan(p),O=chain(g*Math.min(.7,8/(l+6)),a,.35);for(let i=0;i<n;i++){const t=A.currentTime+l/500+i*rate;if(play(GS(),t,1.1,R(.9,1),O,0,cl(20000/(l*.12+1),800,9000)))continue;noise(t,.07,3200,400,1,O);tone(t,.06,150,60,.6,O)}};
 o.crack=()=>{if(!A)return;const O=chain(.55,R(-1,1),.15),t=A.currentTime;noise(t,.035,9000,5000,1.2,O,'highpass',.8);if(R()<.35)tone(t+.02,.35,R(1800,3400),R(600,1100),.12,O,'triangle')};
 o.whistle=(p,d)=>{if(!A)return;const{l,p:a}=pan(p),t=A.currentTime,g=Math.min(.32,3.2/(l+4)),O=chain(g,a,.3);const f=tone(t,d,1900,520,.8,O,'sine',d*.8);noise(t,d,3000,900,.5,O,'bandpass',6);return f};
 o.siren=d=>{if(!A)return;if(play('sirene',A.currentTime,.62,1,chain(1,.15,.55)))return;const t=A.currentTime,O=chain(.0001,.1,.5);O.gain.linearRampToValueAtTime(.34,t+d*.85);O.gain.linearRampToValueAtTime(.05,t+d*1.3);for(const m of[1,1.012,1.5]){const s=A.createOscillator();s.type='sawtooth';s.frequency.setValueAtTime(250*m,t);s.frequency.exponentialRampToValueAtTime(790*m,t+d*.9);s.frequency.exponentialRampToValueAtTime(330*m,t+d*1.4);const f=A.createBiquadFilter();f.type='bandpass';f.frequency.value=950;f.Q.value=.9;s.connect(f);f.connect(O);s.start(t);s.stop(t+d*1.4)}};
 o.prop=d=>{if(!A)return;const t=A.currentTime,O=chain(.0001,0,.3);O.gain.linearRampToValueAtTime(.7,t+d*.5);O.gain.linearRampToValueAtTime(.001,t+d);for(const m of[1,1.03]){const s=A.createOscillator();s.type='sawtooth';s.frequency.setValueAtTime(112*m,t);s.frequency.setValueAtTime(112*m,t+d*.42);s.frequency.exponentialRampToValueAtTime(70*m,t+d*.62);const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=750;s.connect(f);f.connect(O);s.start(t);s.stop(t+d)}};
 o.crumble=p=>{if(!A)return;{const{l,p:a}=pan(p);if(play('einsturz',A.currentTime,1.3,R(.92,1.05),chain(Math.min(1.4,20/(l+8)),a,.35),0,cl(30000/(l*.2+1),1800,12000)))return}const{l,p:a}=pan(p),t=A.currentTime,O=chain(Math.min(1.2,16/(l+6)),a,.5);const e=noise(t,5,700,70,1.8,O,'lowpass',.7,br);e.gain.cancelScheduledValues(t);e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(2,t+.9);e.gain.linearRampToValueAtTime(1.4,t+2.2);e.gain.exponentialRampToValueAtTime(.001,t+5);for(let i=0;i<50;i++){const q=R(.1,3.6);noise(t+q,R(.05,.22),R(300,2400),90,R(.2,.8),O,'bandpass',1.2)}};
 o.bolt=()=>{if(!A)return;const O=chain(.75,.12,.12),t=A.currentTime;if(!play('reload-2',t+.38,.9,1.55,O)){o.click(.42);o.click(.86)}};
 o.click=(d=0,f=2600,g=.25)=>{if(!A)return;noise(A.currentTime+d,.045,f,f*.6,g*3,chain(.5,.15,.05),'bandpass',4)};
 o.voice=(p,pitch=150,n=4,g=1)=>{if(!A)return;const{l,p:a}=pan(p),O=chain(g*Math.min(.5,3/(l+3)),a,.35);let t=A.currentTime;const V_=[[730,1150,2500],[560,1750,2500],[320,2100,2800],[520,900,2400]];for(let i=0;i<n;i++){const d=R(.11,.24)*(i==n-1?1.8:1),s=A.createOscillator();s.type='sawtooth';const f=pitch*R(.9,1.35);s.frequency.setValueAtTime(f*.85,t);s.frequency.linearRampToValueAtTime(f*1.15,t+d*.3);s.frequency.linearRampToValueAtTime(f*.75,t+d);const e=A.createGain();e.gain.setValueAtTime(0,t);e.gain.linearRampToValueAtTime(.9,t+.03);e.gain.linearRampToValueAtTime(0,t+d);const v=V_[(R()*4)|0];v.forEach((F,k)=>{const b=A.createBiquadFilter();b.type='bandpass';b.frequency.value=F;b.Q.value=9;const G=A.createGain();G.gain.value=[1,.6,.3][k]*2.2;s.connect(b);b.connect(G);G.connect(e)});noise(t,d*.6,3400,1800,.09,e,'bandpass',1);e.connect(O);s.start(t);s.stop(t+d+.02);t+=d*R(.95,1.4)}};
 o.breath=g=>{if(!A)return;if(SB['breath-3']){play('breath-3',A.currentTime,g*.8,R(.92,1.06),chain(1,0,0));return}const O=chain(g,0,0),t=A.currentTime;const e=noise(t,.9,900,1700,.12,O,'bandpass',1.4);const e2=noise(t+1,1.1,1300,500,.1,O,'bandpass',1.2)};
 o.heart=g=>{if(!A)return;if(play('heartbeat-1',A.currentTime,g*2.2,1.2,chain(1,0,0)))return;const O=chain(g,0,0),t=A.currentTime;tone(t,.16,62,38,1.4,O);tone(t+.21,.18,54,34,1.1,O)};
 o.cry=(p,g=1)=>{if(!A)return;const{l,p:a}=pan(p);play('scream-1',A.currentTime+Math.min(.2,l/340),g*Math.min(.8,5/(l+4)),R(.72,.82),chain(1,a,.6))};
 o.roar=p=>{if(!A)return;const{l,p:a}=pan(p),O=chain(.0001,a,.7),t=A.currentTime;O.gain.linearRampToValueAtTime(.5,t+2);O.gain.linearRampToValueAtTime(.0001,t+9);play('crowd-1',t,1,.8,O,2,1300)};
 o.tick=(conc,ea,eb)=>{if(!A)return;const t=A.currentTime;lp.frequency.setTargetAtTime(conc>.02?mix(18000,260,Math.pow(cl(conc),.35)):18000,t,.05);ring.gain.setTargetAtTime(.05*cl(conc*1.4),t,.06);const f=(e,p)=>{if(p&&!e.s&&SB.panzer_l)e.go();if(p){const q=pan(p);e.S.pan.setTargetAtTime(q.p,t,.1);e.F.frequency.setTargetAtTime(cl(26000/(q.l*.25+1),500,9000),t,.2);e.G.gain.setTargetAtTime(cl(13/(q.l+7))*.9,t,.15)}else e.G.gain.setTargetAtTime(0,t,.4)};f(eng.a,ea);f(eng.b,eb)};
 o.fade=(v,s)=>{if(A)vol.gain.setTargetAtTime(v,A.currentTime,s)};
 return o})();

/* ---------- Soldaten ---------- */
const K=(r,g,b)=>new T.Color(r,g,b),mS=grime({vertexColors:true,roughness:.97},2.4,.75),mM=(()=>{const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:.2});m.onBeforeCompile=s=>{Object.assign(s.uniforms,{tX:{value:TX.met_d},tN:{value:tN},tM:{value:TX.mud_d}});s.vertexShader='varying vec3 vL,vLn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvL=position;vLn=normal;');s.fragmentShader='varying vec3 vL,vLn;uniform sampler2D tX,tN,tM;'+TRI+'\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 vec3 w3=tw(vLn);float l=dot(t3(tX,vL*.45,w3),vec3(.4)),k=t3(tN,vL*.35,w3).r,q=t3(tN,vL*1.7,w3).g;diffuseColor.rgb*=.45+l*2.6;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.06,.03),smoothstep(.6,.72,q+k*.2-.02));diffuseColor.rgb=mix(diffuseColor.rgb,t3(tM,vL*.6,w3)*.55,smoothstep(1.35,.3,vL.y+(k-.5)*1.6)*.8);`)};return m})();
const tf=(g,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0)=>{g.applyMatrix4(new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),V(sx,sy,sz)));return g};
const cyl=(a,b,h,n=10)=>new T.CylinderGeometry(a,b,h,n),box=(x,y,z)=>new T.BoxGeometry(x,y,z),sph=(r,a=12,b=9)=>new T.SphereGeometry(r,a,b),lat=(p,n=14)=>new T.LatheGeometry(p.map(q=>new T.Vector2(q[0],q[1])),n);
const WOOD=K(.13,.065,.032),MET=K(.05,.05,.055),SKIN=K(.42,.27,.2),LEA=K(.035,.028,.022);
const gRifle=merge([tf(box(.045,.055,.62),0,0,-.02),tf(box(.04,.1,.32),0,-.045,.36,1,1,1,-.16),tf(cyl(.011,.013,.62,8),0,.025,-.55,1,1,1,Math.PI/2),tf(box(.03,.04,.2),0,.035,.08),tf(cyl(.008,.008,.08,6),.05,.03,.13,1,1,1,0,0,1.3)],[WOOD,WOOD,MET,MET,MET]);
function kit(de){const co=de?K(.125,.135,.115):K(.24,.185,.115),dk=co.clone().multiplyScalar(.7),pt=de?K(.12,.125,.115):K(.17,.13,.085);
 const torso=merge([tf(lat([[.001,-.02],[.155,0],[.165,.12],[.185,.28],[.19,.4],[.13,.49],[.065,.53],[.001,.54]]),0,0,0,1.12,1,.72),tf(lat([[.27,-.36],[.235,-.2],[.17,.02],[.16,.05]]),0,0,0,1,1,.85),tf(cyl(.172,.172,.05,16),0,.06,0,1.12,1,.76),tf(cyl(.075,.095,.09,12),0,.52,0),tf(box(.09,.08,.05),-.1,.07,-.14),tf(box(.09,.08,.05),.1,.07,-.14),tf(sph(.1),-.17,-.05,.09,1,1.1,.7),tf(sph(.085),.16,-.05,.12,.9,1.3,.8),tf(box(.24,.13,.1),0,.34,.16),tf(cyl(.02,.02,.5,6),.1,.28,-.13,1,1,.5,.05,0,.2),tf(cyl(.02,.02,.5,6),-.1,.28,-.13,1,1,.5,.05,0,-.2)],[co,dk,LEA,de?K(.3,.3,.3):dk,LEA,LEA,dk,K(.07,.07,.06),dk,LEA,LEA]);
 const helm=de?[[.001,.15],[.045,.146],[.085,.128],[.112,.095],[.124,.05],[.127,.0],[.133,-.035],[.15,-.062],[.146,-.066],[.122,-.03]]:[[.001,.15],[.07,.138],[.115,.095],[.135,.03],[.145,-.015],[.158,-.035],[.15,-.036],[.125,-.01]];
 const hc=de?K(.115,.125,.118):K(.12,.13,.085);
 const head=merge([tf(sph(.1,14,11),0,.09,-.005,.86,1.16,1),tf(sph(.05),0,.03,-.05,1,.8,.9),tf(box(.022,.045,.03),0,.085,-.105,1,1,1,-.25),tf(cyl(.05,.06,.1,10),0,-.02,.01),tf(lat(helm.slice().reverse(),22),0,de?.112:.12,0,.93,1,1.1),tf(box(.05,.012,.012),0,.098,-.1),tf(cyl(.085,.1,.07,12),0,.0,.01)],[SKIN,SKIN,SKIN,SKIN,hc,K(.06,.04,.03),de?K(.22,.21,.2):dk]);
 return{torso,head,ua:merge([tf(new T.CapsuleGeometry(.064,.24,4,10),0,-.13,0),tf(sph(.068),0,-.01,0)],[co,co]),la:merge([tf(cyl(.061,.05,.25,10),0,-.12,0),tf(sph(.061),0,0,0),tf(sph(.043),0,-.285,0,.8,1.25,1)],[co,co,LEA]),
 ul:merge([tf(cyl(.09,.066,.43,10),0,-.215,0),tf(sph(.088),0,0,0)],[pt,pt]),ll:merge([tf(cyl(.062,.05,.42,10),0,-.2,0),tf(sph(.064),0,0,0),tf(cyl(.068,.056,.28,10),0,-.27,0),tf(box(.09,.08,.26),0,-.44,-.055)],[pt,pt,LEA,LEA])}}
const KD=kit(true),KR=kit(false),D0=V(0,-1,0),v1=V(),v2=V(),v3=V();
function ik(u,l,a,t,l1,l2,pole){v1.copy(t).sub(a);let L=v1.length();v1.divideScalar(L||1);L=Math.min(L,l1+l2-.002);const p=(l1*l1-l2*l2+L*L)/(2*L),h=Math.sqrt(Math.max(0,l1*l1-p*p));v2.copy(pole).addScaledVector(v1,-pole.dot(v1)).normalize();v3.copy(v1).multiplyScalar(p).addScaledVector(v2,h);
 u.position.copy(a);l.position.copy(a).add(v3);u.quaternion.setFromUnitVectors(D0,v2.copy(v3).normalize());v1.multiplyScalar(L).sub(v3).normalize();l.quaternion.setFromUnitVectors(D0,v1)}
const SL=V(-.188,.461,-.015),SR=V(.188,.461,-.015),jv=n=>V(...JO[n]),REST={},UPV=D0.clone();
const L_ua=jv('ua.L').distanceTo(jv('la.L')),L_la=jv('la.L').distanceTo(jv('ha.L')),L_ul=jv('ul.L').distanceTo(jv('ll.L')),L_ll=jv('ll.L').distanceTo(jv('fo.L')),HIPY=JO.pelvis[1];
const BO=['pelvis','chest','head','ua.L','la.L','ha.L','ua.R','la.R','ha.R','ul.L','ll.L','fo.L','ul.R','ll.R','fo.R'];
const NX={ua:'la',la:'ha',ha:0,ul:'ll',ll:'fo'};const INV=BO.map(b=>{const[a,s]=b.split('.'),q=new T.Quaternion();if(a!='pelvis'&&a!='chest'&&a!='head'&&a!='fo'){const d=a=='ha'?jv('ha.'+s).sub(jv('la.'+s)):jv(NX[a]+'.'+s).sub(jv(b));q.setFromUnitVectors(D0,d.normalize())}REST[b]=q;return new T.Matrix4().compose(jv(b),q,ONE).invert()});
const mSol=de=>{const m=new T.MeshStandardMaterial({map:TX[(de?'de':'ru')+'_d'],normalMap:TX[(de?'de':'ru')+'_n'],roughness:.92});m.color.setScalar(R(1.15,1.5));m.normalScale.set(1.2,1.2);m.uB={value:0};m.uS={value:R(9)};m.onBeforeCompile=s=>{s.uniforms.uB=m.uB;s.uniforms.uS=m.uS;s.uniforms.tN={value:tN};
 s.vertexShader='varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;');s.fragmentShader='varying vec3 vR;uniform float uB,uS;uniform sampler2D tN;float bl;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 {float n=texture2D(tN,vR.xy*1.7+uS).r,k=texture2D(tN,vR.zy*7.+vR.xy*5.+uS).g;float d=length((vR-vec3(sin(uS)*.09,1.22-uB*.12,0.))*vec3(1.3,.8,.7));float salt=smoothstep(.55,.79,n*.38+k*.62+.12*smoothstep(1.4,1.65,vR.y));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.39,.415,.44),salt*.43);
 diffuseColor.rgb*=.63+.37*smoothstep(.04,.44,vR.y+.09*(k-.5));
 bl=smoothstep(.04,-.05,d-uB*.36+(n-.5)*.34+(k-.5)*.16)*step(.01,uB);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.25+vec3(.05,.004,.003)*(.5+k),bl*.85);}`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.6,bl);')};m.customProgramCacheKey=()=>'sol';return m};
const mRif=new T.MeshStandardMaterial({map:TX.gun_d,normalMap:TX.gun_n,roughnessMap:TX.gun_a,metalnessMap:TX.gun_a,metalness:.85,roughness:.9});
// Split only this casualty's index buffer. Shared uniforms and other men stay intact.
const tornMat=new T.MeshStandardMaterial({color:0x501619,roughness:.71,flatShading:true});
function tornEdge(radius){
 const geo=new T.IcosahedronGeometry(radius,1),p=geo.attributes.position;
 for(let i=0;i<p.count;i++){
  const v=V().fromBufferAttribute(p,i);
  v.multiplyScalar(1+.15*Math.sin(v.x*163+v.z*111+v.y*91));
  p.setXYZ(i,v.x,v.y*.72,v.z);
 }
 geo.computeVertexNormals();
 return new T.Mesh(geo,tornMat);
}
function separate(m,leg,side,dir){
 const key=(leg?'ll.':'la.')+side, bone=m.B[key], id=BO.indexOf(key);
 const src=m.m.geometry,{skinIndex:j,skinWeight:w}=src.attributes;
 const weights=new Float32Array(j.count);
 for(let i=0;i<j.count;i++)for(let k=0;k<4;k++){
  const b=j.array[i*4+k];
  if(b===id||b===id+1)weights[i]+=w.array[i*4+k]/255;
 }
 const keep=[],loose=[],idx=src.index.array;
 for(let i=0;i<idx.length;i+=3){
  const a=idx[i],b=idx[i+1],c=idx[i+2];
  (weights[a]+weights[b]+weights[c]>1.5?loose:keep).push(a,b,c);
 }
 if(!loose.length)return;
 const body=new T.BufferGeometry();
 for(const [name,attr] of Object.entries(src.attributes))body.setAttribute(name,attr);
 body.setIndex(keep);m.m.geometry=body;m.mat.side=T.DoubleSide;
 const geo=new T.BufferGeometry(),pts=[],uv=[],norm=[],ids=[],remap=new Map();
 const offset=leg?.24:.155,rad=leg?.093:.078;
 for(const i of loose){
  if(!remap.has(i)){
   remap.set(i,remap.size);
   const v=V().fromBufferAttribute(src.attributes.position,i).applyMatrix4(INV[id]);
   pts.push(v.x,v.y+offset,v.z);
   uv.push(src.attributes.uv.getX(i),src.attributes.uv.getY(i));
   norm.push(...V().fromBufferAttribute(src.attributes.normal,i).transformDirection(INV[id]).toArray());
  }
  ids.push(remap.get(i));
 }
 for(const [name,a,size] of [['position',pts,3],['normal',norm,3],['uv',uv,2]])geo.setAttribute(name,new T.Float32BufferAttribute(a,size));
 geo.setIndex(ids);
 const obj=new T.Mesh(geo,new T.MeshStandardMaterial({map:m.mat.map,color:m.mat.color,side:T.DoubleSide,roughness:.94}));
 obj.castShadow=obj.receiveShadow=true;obj.scale.setScalar(m.s);
 const edge=tornEdge(rad);edge.position.y=offset;obj.add(edge);bone.add(tornEdge(rad));
 bone.getWorldQuaternion(obj.quaternion);
 bone.localToWorld(obj.position.set(0,-offset,0));sc.add(obj);
 const v=dir.clone().multiplyScalar(R(1.4,3.3));v.x+=(side==='L'?-1:1)*R(.9,2);v.y=R(2,4);
 const axis=V(R(-1,1),.3,R(-1,1)).normalize(),spin=R(6,12),rot=new T.Quaternion();
 const rest=new T.Quaternion().setFromEuler(new T.Euler(0,R(6.28),Math.PI/2,'YXZ'));
 let settling=false;
 (m.parts??=[]).push(dt=>{
  const p=obj.position;
  if(!settling){
   v.y-=9.8*dt;p.addScaledVector(v,dt);
   obj.quaternion.premultiply(rot.setFromAxisAngle(axis,spin*dt));
   if(v.y<0&&p.y<=H(p.x,p.z)+rad){settling=true;stain(p.x,p.z,.48)}
  }
  if(settling){
   obj.quaternion.slerp(rest,1-Math.exp(-16*dt));p.y=H(p.x,p.z)+rad*m.s;
   if(obj.quaternion.angleTo(rest)<.005)return true;
  }
  return false;
 });
}
class Sol{constructor(de,x,z,name){this.de=de;this.name=name;this.g=new T.Group();this.t=new T.Group();const b=()=>new T.Bone();this.B={};for(const n of BO)this.B[n]=b();const B=this.B;
  this.g.add(this.t,B.pelvis,B['ul.L'],B['ll.L'],B['fo.L'],B['ul.R'],B['ll.R'],B['fo.R']);this.t.add(B.chest,B.head,B['ua.L'],B['la.L'],B['ha.L'],B['ua.R'],B['la.R'],B['ha.R']);
  B.chest.position.copy(jv('chest')).sub(jv('pelvis'));this.h=B.head;this.h.position.copy(jv('head')).sub(jv('pelvis'));this.a=[B['ua.L'],B['la.L'],B['ua.R'],B['la.R']];this.l=[B['ul.L'],B['ll.L'],B['ul.R'],B['ll.R']];
  const m=new T.SkinnedMesh(ME[de?'de':'ru'],this.mat=mSol(de));m.castShadow=m.receiveShadow=true;m.frustumCulled=false;this.g.add(m);m.bind(new T.Skeleton(BO.map(n=>B[n]),INV),new T.Matrix4());this.m=m;
  this.r=new T.Group();const rm=new T.Mesh(ME.gunlow,mRif);rm.position.z=-.25;rm.castShadow=true;this.r.add(rm);this.t.add(this.r);sc.add(this.g);
  this.p=V(x,H(x,z),z);this.yaw=de?0:Math.PI;this.st=de?'cover':'run';this.c=R(3);this.ph=R(6);this.dk=1;this.up=0;this.dead=0;this.vel=V();this.s=R(.945,1.06);this.g.scale.setScalar(this.s);this.act=R(1,4);
  if(de){
   this.mat.color.multiply(new T.Color().setRGB(R(.82,1.11),R(.88,1.09),R(.79,1.05)));
   this.exhale=R(.2,2.4);this.h.scale.setScalar(R(.95,1.045));
  }this.shoot=0;this.pose(0)}
 fin2(lean,flat){const B=this.B;B.pelvis.position.copy(this.t.position);B.pelvis.quaternion.copy(this.t.quaternion).slerp(Q.identity(),.45);
  for(const s of['L','R']){const la=B['la.'+s],ha=B['ha.'+s];ha.position.copy(v1.set(0,-L_la,0).applyQuaternion(la.quaternion)).add(la.position);ha.quaternion.copy(la.quaternion);
   const ll=B['ll.'+s],fo=B['fo.'+s];fo.position.copy(v1.set(0,-L_ll,0).applyQuaternion(ll.quaternion)).add(ll.position);fo.quaternion.copy(ll.quaternion).multiply(Q.copy(REST['ll.'+s]).invert());if(flat)fo.quaternion.slerp(Q.identity(),flat)}}
 pose(dt){const g=this.g,t=this.t,r=this.r;let hy,lean,f1=[-.11,0,0],f2=[.11,0,0],hx=0;const tm=now;
  if(this.dead){
   if(this.parts)for(let i=this.parts.length-1;i>=0;i--)if(this.parts[i](dt))this.parts.splice(i,1);
   this.dead+=dt;const k=ss(0,.55,this.dead),d=this.dir;if(this.air){this.vel.y-=9.8*dt;this.p.addScaledVector(this.vel,dt);const h=H(this.p.x,this.p.z)+.1;if(this.p.y<=h&&this.vel.y<0){this.p.y=h;this.air=0;dust(this.p.x,h,this.p.z,0,.5,0,2)}}
   else this.p.y=mix(this.p.y,H(this.p.x,this.p.z)+.13,1-Math.exp(-dt*6));
   g.position.copy(this.p);g.rotation.set(0,this.yaw,0);EU.set(d*k*1.5,this.tw*k,0);g.quaternion.multiply(Q.setFromEuler(EU));const o=this.fl,fk=this.air?Math.sin(this.dead*14)*.18:0;
   t.position.set(0,mix(.86,HIPY,k),0);t.rotation.set(-.15*k*d,this.tw*.4,o[4]*.3);this.h.rotation.set(o[5]*.5*k,o[4]*k,0);
   ik(this.a[0],this.a[1],SL,V(-.3-o[0]*.25,.42+o[1]*.4+fk,-.12*o[2]),L_ua,L_la,V(-1,-.4,.2));ik(this.a[2],this.a[3],SR,V(.28+o[2]*.25,.3-o[3]*.45-fk,-.14*o[0]),L_ua,L_la,V(1,-.4,.2));
   ik(this.l[0],this.l[1],V(-.11,HIPY-.01,0),V(-.16-o[1]*.12,.08+Math.abs(o[3])*.22+fk,-.1),L_ul,L_ll,V(-.5,0,-1));ik(this.l[2],this.l[3],V(.11,HIPY-.01,0),V(.15+o[2]*.14,.08+Math.abs(o[0])*.12-fk,0),L_ul,L_ll,V(.5,0,-1));
   r.position.set(.46,.25,.09*d);r.rotation.set(1.5,.0,.5*o[1]);this.fin2(0,0);this.mat.uB.value=this.parts?cl(.52+this.dead*.15,0,1):cl((this.dead-.4)*.1,0,.6);if(!this.air&&!this.stn&&this.dead>1.2){this.stn=1;this.sk=0}if(this.stn&&this.sk<1){this.sk+=dt*.06;stain(this.p.x,this.p.z,this.sk)}return}
  if(this.st=='sit'){const b=Math.sin(tm*(this.fin?0:3.4))*.012,w=this.fin?cl((tm-this.fin)*.6):0;this.p.y=H(this.p.x,this.p.z);g.position.copy(this.p);g.rotation.set(0,this.yaw,0);t.position.set(0,.2,0);t.rotation.set(.42+b,0,.08);this.h.rotation.set(mix(-.3+Math.sin(tm*.9)*.08,-.75,w),mix(Math.sin(tm*.5)*.15-.25,.3,w),w*.25);
   ik(this.a[0],this.a[1],SL,V(mix(-.05,-.32,w),mix(.1,-.02,w),mix(-.22,-.12,w)),L_ua,L_la,V(-1,-.3,.1));ik(this.a[2],this.a[3],SR,V(mix(.1,.36,w),mix(.16,-.04,w),mix(-.24,-.1,w)),L_ua,L_la,V(1,-.3,.1));
   ik(this.l[0],this.l[1],V(-.11,.2,0),V(-.2,.09,-.84),L_ul,L_ll,V(-.4,1,0));ik(this.l[2],this.l[3],V(.11,.2,0),V(.16,.09,-.56),L_ul,L_ll,V(.2,1,0));r.position.set(.55,-.1,-.2);r.rotation.set(0,.6,1.4);this.fin2(0,.35);this.mat.uB.value=Math.min(.5,this.mat.uB.value+dt*.018);return}
  const run=this.st=='run';if(run){const a=this.ph+=dt*8.6,s=.36,q=.2;hy=.84+Math.abs(Math.sin(a))*.05;lean=-.42;f1=[-.1,Math.max(0,Math.cos(a))*q,-Math.sin(a)*s];f2=[.1,Math.max(0,-Math.cos(a))*q,Math.sin(a)*s];hx=Math.sin(a)*.12}
  else{this.up=mix(this.up,this.want||0,1-Math.exp(-dt*5));const u=this.up;hy=mix(.44,this.de?.82:.62,u);lean=mix(-.55,-.16,u);f1=[-.17,.05,-.2];f2=[.16,.07,.22]}
  const br=Math.sin(tm*2+this.c)*.008;this.p.y=mix(this.p.y,H(this.p.x,this.p.z),.3);g.position.copy(this.p);g.rotation.set(0,this.yaw,0);t.position.set(0,hy+br,0);t.rotation.set(lean,hx,0);this.shoot=Math.max(0,this.shoot-dt*5);
  if(run){r.position.set(.03,.17,-.27);r.rotation.set(.35,.95,.2)}else{const u=this.up;r.position.set(mix(.03,.12,u),mix(.2,.52,u),mix(-.26,-.26+this.shoot*.06,u));r.rotation.set(mix(.5,-lean+this.shoot*.05,u),mix(.7,0,u),0)}
  this.h.rotation.set(-lean*.8+(run?0:mix(-.2,.0,this.up)),run?0:mix(.3*Math.sin(tm*.6+this.c),-.1,this.up),0);r.updateMatrix();const hr=V(.035,-.02,.2).applyMatrix4(r.matrix),hl=V(-.035,-.045,-.27).applyMatrix4(r.matrix);
  ik(this.a[0],this.a[1],SL,hl,L_ua,L_la,V(-.6,-1,0));ik(this.a[2],this.a[3],SR,hr,L_ua,L_la,V(1,-.8,.4));
  ik(this.l[0],this.l[1],V(-.11,hy-.01,0),V(f1[0],f1[1]+.075,f1[2]),L_ul,L_ll,V(-.15,0,-1));ik(this.l[2],this.l[3],V(.11,hy-.01,0),V(f2[0],f2[1]+.075,f2[2]),L_ul,L_ll,V(.15,0,-1));this.fin2(lean,run?.25:.85);
  if(this.de){
   this.h.rotation.z=.055*Math.sin(tm*.76+this.ph);
   this.h.rotation.y+=.16*(1-this.up)*Math.sin(tm*1.25+this.ph);
   if((this.exhale-=dt)<0){
    this.exhale=R(2.2,4.3);
    const v=this.h.localToWorld(V(0,.01,-.14));
    for(let i=0;i<3;i++)sp(v.x,v.y,v.z,R(-.23,-.09),R(.11,.24),R(-.68,-.32),R(.78,1.36),.033,.32,[.67,.71,.76],.19,{fi:.15});
   }
  }
 }
 muz(){return this.r.localToWorld(V(0,.05,-.87))}
 fire(){this.shoot=1;const m=this.muz();muzzle(m,.45);snd.shot(m);const to=this.de?V(R(-6,6),R(.4,1.6),-45):V(cam.position.x+R(-3,3),cam.position.y+R(-.6,1.2),cam.position.z);if(R()<.4)tracer(m,to)}
 kill(from,pw=0){if(this.dead)return;this.dead=.001;this.fl=[0,0,0,0,0,0].map(()=>R(-1,1));this.tw=R(-.7,.7);const d=from?this.p.clone().sub(from):V(R(-1,1),0,this.de?1:-1);d.y=0;d.normalize();this.dir=(d.z>0)==(this.de)?1:-1;if(pw){this.air=1;this.vel.copy(d).multiplyScalar(pw*R(.7,1.1));this.vel.y=pw*R(.8,1.2);this.p.y+=.15}
  if(this.de&&pw>=5){
   const side=d.x>0?'L':'R',leg=R()<.5;
   separate(this,leg,side,d);
   if(pw>=6||R()<.35)separate(this,!leg,side==='L'?'R':'L',d);
  }
  if(this.de){roll();if(R()<.75)snd.cry(this.p)}}
}
const muzzle=(m,s)=>{sp(m.x,m.y,m.z,0,0,0,.06,s*.5,s,[9,5.5,2.4],1,{ad:1,t:1,fi:.01});sp(m.x,m.y,m.z,R(-.3,.3),.5,-.6,.9,.1,s*1.7,[.45,.44,.42],.3)};
const NAMES=[['Krüger',34,-2.1],['Lenz',19,2.3],['Hartl',22,-4.6],['Weber',27,4.6],['Moser',20,-6.9],['Pichler',24,6.8],['Brandt',31,8.2]];
let men=[],foe=[],now=0;
function roll(){$('names').innerHTML='';for(const m of men){const d=document.createElement('div');d.textContent=m.name+', '+m.age;if(m.dead||m.fin)d.className='d';$('names').append(d)}const d=document.createElement('div');d.textContent='Du';$('names').append(d)}

/* ---------- Panzer ---------- */
function tank(de){const g=new T.Group(),k=de?'p4':'t34',mat=new T.MeshStandardMaterial({map:TX[k+'_d'],normalMap:TX[k+'_n'],roughness:.58,metalness:.22});mat.color.setScalar(1.45);const mk=n=>{const o=new T.Mesh(ME[n],mat);o.castShadow=o.receiveShadow=true;return o};
 g.add(mk(k+'h'));const tu=new T.Group();tu.add(mk(k+'t'));tu.position.set(0,de?1.87:1.78,-.35);g.add(tu);
 const LN=54,tr=new T.InstancedMesh((()=>{const a=[box(.46,.035,.17),tf(box(.05,.09,.07),0,.05,0),tf(box(.44,.03,.03),0,-.028,.0),tf(cyl(.016,.016,.5,6),0,0,.095,1,1,1,0,0,Math.PI/2),tf(box(.16,.045,.12),-.13,-.012,0),tf(box(.16,.045,.12),.13,-.012,0)];return merge(a)})(),mSteel,LN*2);tr.castShadow=true;tr.frustumCulled=false;g.add(tr);
 const pth=u=>{const S=5.44,r=.4,P_=2*S+2*Math.PI*r;u=((u%P_)+P_)%P_;if(u<S)return[-S/2+u,.05,0];u-=S;const q=Math.PI*r;if(u<q){const a=u/r;return[S/2+Math.sin(a)*r,.72-.33*Math.cos(a)*1.9*(Math.cos(a)>0?1:.55)-0,-a]}u-=q;if(u<S)return[S/2-u,1.07-.09*Math.sin(u/S*Math.PI),Math.PI];u-=S;const a=u/r;return[-S/2-Math.sin(a)*r,.72+.33*Math.cos(a)*(Math.cos(a)>0?1.05:1.9),Math.PI-a]};
 const o={g,tu,tr,de,mat,roll:0,sp:0,al:1,yaw:0,tr0(){const P_=2*5.44+2*Math.PI*.4;for(let i=0;i<LN;i++){const[z,y,a]=pth(i/LN*P_+this.roll);for(const s of[0,1]){Q.setFromAxisAngle(V(1,0,0),a);tr.setMatrixAt(i+s*LN,M4.compose(V(s?1.24:-1.24,y,z),Q,ONE))}}tr.instanceMatrix.needsUpdate=true}};o.tr0();g.visible=false;sc.add(g);return o}
const T34=tank(false),T34b=tank(false),P4=tank(true),TK=[T34,T34b,P4];
function tkUp(o,dt){if(!o.g.visible)return;const f=V(-Math.sin(o.yaw),0,-Math.cos(o.yaw)),p=o.g.position;if(o.al&&o.sp){p.addScaledVector(f,o.sp*dt);o.roll-=o.sp*dt;o.tr0();if(R()<dt*9)dust(p.x-f.x*3,p.y+.3,p.z-f.z*3,R(-.5,.5),.5,R(-.5,.5),2.6);if(R()<dt*14)sp(p.x-f.x*3,p.y+1.3,p.z-f.z*3,-f.x,1.2,-f.z,2,.2,1.5,[.09,.085,.08],.5);dig2(p.x,p.z)}
 const a=H(p.x+f.x*2,p.z+f.z*2),b=H(p.x-f.x*2,p.z-f.z*2);p.y=mix(p.y,(a+b)/2-.02,1-Math.exp(-dt*5));o.g.rotation.set(Math.atan2(a-b,4)*.8+(o.kick||0)*.04,o.yaw,Math.sin(now*17)*.004*(o.al?1:0),'YXZ');o.kick=(o.kick||0)*Math.exp(-dt*6);
 if(o.aim&&o.al){const d=Math.atan2(-(o.aim.x-p.x),-(o.aim.z-p.z))-o.yaw;const e=Math.atan2(Math.sin(d-o.tu.rotation.y),Math.cos(d-o.tu.rotation.y));o.tu.rotation.y+=cl(e,-.5*dt,.5*dt)}
 if(!o.al){if(R()<dt*16)sp(p.x+R(-.6,.6),p.y+1.9,p.z+R(-.8,.8),R(-.3,.3),R(1.5,3.4),0,R(4,8),.7,R(4,7),[.045,.04,.038],.8,{dr:.25});if(R()<dt*20)sp(p.x+R(-.8,.8),p.y+R(1.4,2.2),p.z+R(-1.2,1.2),0,R(1.5,3),0,.6,.5,.9,[3.4,1.35,.3],.7,{ad:.9,t:1})}}
function dig2(x,z){for(const s of[-1.2,1.2]){const i=Math.round((x+s-X0)/ST),j=Math.round((z-Z0)/ST),k=j*GX+i;if(gA[k*3]>.05){gA[k*3]*=.8;gG.attributes.aG.needsUpdate=true}}}
function tkFire(o,to,cb){if(!o.al||!o.g.visible)return;const m=o.tu.localToWorld(V(0,.34,o.de?-4.2:-3.7));o.kick=2.5;muzzle(m,2.6);for(let i=0;i<9;i++)dust(m.x,m.y-.8,m.z,R(-3,3),R(.3,1),R(-3,3),3.4);snd.kan(m);lightAt(m,260);later(.13,()=>{boom(to,1.15);cb&&cb()})}
function tkDie(o){if(!o.al)return;o.al=0;o.sp=0;const p=o.g.position.clone();p.y+=1.2;boom(p,1.7,true);o.tu.rotation.z=.16;o.tu.position.y+=.16;o.tu.position.x+=.3;mixT(o)}
const mixT=o=>{o.mat.color.set(.32,.28,.25);o.mat.roughness=.95;o.mat.metalness=0};

/* ---------- Flugzeuge ---------- */
function plane(st){const g=new T.Group(),co=st?K(.09,.105,.085):K(.11,.12,.09),p=[tf(lat([[.001,-5.4],[.18,-5.2],[.42,-2.5],[.62,.8],[.66,2.6],[.55,4],[.25,4.6],[.001,4.7]],14),0,0,0,1,1,1,-Math.PI/2),tf(box(.62,.5,2.4),0,.62,-.2),tf(box(3.8,.09,.9),0,.35,5),tf(box(.09,1.4,1),0,.95,5)],c=[co,K(.2,.23,.26),co,co];
 for(const s of[-1,1]){if(st){p.push(tf(box(2.4,.18,2.3),s*1.4,-.45,-.6,1,1,1,0,0,-s*.24),tf(box(5,.14,1.9),s*4.9,-.35,-.5,1,1,1,0,0,s*.14),tf(box(.34,1.1,1),s*2.4,-1.3,-.7));c.push(co,co,co)}else{p.push(tf(box(6.6,.16,2.2),s*3.6,-.25,-.5,1,1,1,0,0,s*.06));c.push(co)}}
 let m;if(st){const q=new T.MeshStandardMaterial({map:TX.ju_d,normalMap:TX.ju_n,roughness:.6,metalness:.2});m=new T.Mesh(ME.juh,q);g.add(g.bomb=new T.Mesh(ME.jut,q))}else m=new T.Mesh(merge(p,c),mM);m.frustumCulled=false;g.add(m);const d=new T.Mesh(new T.CircleGeometry(1.7,24),new T.MeshBasicMaterial({color:0x222222,transparent:true,opacity:.22,side:2,depthWrite:false}));d.position.z=st?-5.2:-4.75;g.add(d);g.visible=false;g.scale.setScalar(1.15);sc.add(g);return g}
const stuka=plane(true),il2=plane(false),air=[];
function stukaRun(tgt,cb){const a=tgt.clone().add(V(45,95,55)),b=tgt.clone().add(V(6,24,8)),c=tgt.clone().add(V(-70,60,-120));snd.siren(4.2);stuka.bomb.visible=true;let rel=0;air.push({g:stuka,t:0,d:8,f(k,o){const s=k*8;if(s<4.2){const u=s/4.2;o.lerpVectors(a,b,u*u*.45+u*.55)}else{const u=(s-4.2)/3.8,n=b.clone().add(V(-8,-14,-14));o.copy(b).multiplyScalar((1-u)**2).addScaledVector(n,2*u*(1-u)).addScaledVector(c,u*u);if(!rel){rel=1;stuka.bomb.visible=false;later(.75,()=>{boom(tgt.clone(),2.3);cb&&cb()})}}}})}
function strafe(x,cb){snd.prop(6.4);let n=0;air.push({g:il2,t:0,d:6.4,f(k,o){o.set(x+Math.sin(k*5)*1,34-Math.sin(k*Math.PI)*17,mix(-150,130,k));const z=mix(-70,16,(k*6.4-1.6)/1.5);if(k*6.4>1.6&&z<14&&n<34){while(n<(k*6.4-1.6)/1.5*34&&n<34){const q=mix(-60,13,n/33);for(const s of[-1.1,1.1]){const px=x+s+R(-.3,.3);if(Math.abs(q-pl.z)<1.2&&Math.abs(px-pl.x)<1)hurt(22);spurt(px,q,1.7)}if(n%4==0){snd.mg(V(x,2,q),4,.045,1.7);tracer(o.clone(),V(x,0,q))}n++}if(n>=30&&cb){cb();cb=0}}}})}
function airUp(dt){const o=V();for(let i=air.length-1;i>=0;i--){const a=air[i],k0=a.t/a.d;a.t+=dt;const k=a.t/a.d;if(k>=1){a.g.visible=false;air.splice(i,1);continue}a.f(Math.min(1,k+.012),o);const n=o.clone();a.f(k,o);a.g.visible=true;a.g.position.copy(o);a.g.lookAt(o.clone().multiplyScalar(2).sub(n))}}
const spurt=(x,z,s=1)=>{const y=H(x,z);for(let i=0;i<4;i++)sp(x,y,z,R(-.6,.6),R(3,6.5)*s*.8,R(-.6,.6),R(.5,.9),.12,R(.4,.8)*s,[.17,.145,.12],.85,{t:3,g:9,dr:.4});dust(x,y+.1,z,0,.6,0,1.1*s)};

/* ---------- Explosion ---------- */
const lightAt=(p,i)=>{const l=PL[fi=1-fi];l.position.copy(p);l.position.y+=1;flash[fi]=i};
let tq=[],trm=0,conc=0,lens=0,red=0,skyF=0;const later=(t,f)=>tq.push([t,f]),trauma=x=>trm=Math.min(1.25,trm+x);
function boom(p,s=1,keep){const g=H(p.x,p.z),onG=p.y<g+1.6;const x=p.x,y=onG?g+.2:p.y,z=p.z;
 if(onG)for(let i=0;i<14;i++){
  const angle=i*2.4,speed=R(3.2,7)*s;
  sp(x,y+.08,z,Math.sin(angle)*speed,R(.45,1.3),Math.cos(angle)*speed,R(1.45,3.2),.12,R(.9,1.7)*s,[.56,.59,.62],.51,{dr:1.55,fi:.055});
 }
 sp(x,y+.6,z,0,0,0,.13,2*s,6.5*s,[7,4.4,2],1,{ad:1,t:2,fi:.01});for(let i=0;i<11;i++)sp(x+R(-.7,.7)*s,y+R(.2,1.6)*s,z+R(-.7,.7)*s,R(-4,4)*s,R(1,7)*s,R(-4,4)*s,R(.3,.65),.5*s,R(1.2,2.4)*s,[5,1.9,.45],.9,{ad:.9,t:1,fi:.02,dr:3});
 for(let i=0;i<30;i++){const a=R(6.28),q=R(.2,3.4)*s,k=R(.7,1.2);sp(x+Math.cos(a)*.5,y,z+Math.sin(a)*.5,Math.cos(a)*q,R(5,15.5)*Math.sqrt(s),Math.sin(a)*q,R(1.2,2.5),.35*s,R(1.1,2.3)*s,[.115*k,.095*k,.078*k],1,{t:3,g:9.2,dr:.35,fi:.02})}
 for(let i=0;i<13;i++){const k=R(.7,1.1);sp(x+R(-1,1)*s,y+R(.3,3)*s,z+R(-1,1)*s,R(-1.4,1.4),R(.8,3.6)*s,R(-1.4,1.4),R(4,9),.8*s,R(3,5.4)*s,[.15*k,.135*k,.12*k],.75,{dr:.8})}
 for(let i=0;i<12;i++){const a=i/12*6.28;dust(x,y+.2,z,Math.cos(a)*R(5,9)*s,R(.2,.9),Math.sin(a)*R(5,9)*s,3.2*s)}
 for(let i=0;i<34*s;i++){const a=R(6.28),q=R(1,8.5);chunk(x,y+.2,z,Math.cos(a)*q,R(4,14),Math.sin(a)*q,R(.05,.28))}
 for(let i=0;i<9;i++)sp(x,y+.4,z,R(-9,9),R(4,13),R(-9,9),R(.5,1.3),.05,.03,[8,3.4,.9],1,{ad:1,t:2,g:9,dr:.2,fi:.01});
 lightAt(V(x,y+1,z),900*s);skyF=Math.min(1,skyF+.35*s);if(onG&&!keep)dig(x,z,1.25*s,.75*s);if(!onG||Math.abs(x)>8.5)shatter(V(x,Math.max(y,1),z),1.9*s);
 const P0=V(x,y,z);snd.boom(P0,s);const d=P0.distanceTo(cam.position);trauma(cl(7.5*s/(d+2.2)));
 if(d<13*s&&state==1){const k=cl(1.15-d/(13*s));conc=Math.min(1,conc+k*1.15);lens=Math.min(1,lens+k*.9);if(d<7*s)hurt((pl.duck?.35:1)*34*(1-d/(7*s)));for(let i=0;i<8;i++)later(R(.2,1.6),()=>{const f=V(R(-.8,.8),R(.3,1.4),-R(.7,1.8)).applyQuaternion(cam.quaternion).add(cam.position);sp(f.x,f.y+.8,f.z,0,-1,0,.9,.03,.05,[.1,.085,.07],1,{t:3,g:6})})}
 for(const m of foe)if(!m.dead){const q=m.p.distanceTo(P0);if(q<4.2*s)m.kill(P0,mix(6,2,q/(4.2*s)))}
 for(const m of men)if(!m.dead&&m.st!='sit'&&!m.safe&&m.p.distanceTo(P0)<2.6*s)m.kill(P0,5)}
function shell(x,z,s=1,cb,d=1.35){const p=V(x,H(x,z),z);snd.whistle(p,d);later(d,()=>{boom(p,s);cb&&cb()})}

/* ---------- Spieler und Waffe ---------- */
const pl={x:0,z:1.75,yaw:0,pitch:-.02,duck:0,dk:0,aim:0,ak:0,hp:100,mag:5,cy:0,rl:0,gr:4,mx:0,mz:0,bob:0,rec:0,fall:0};let state=0,clock=0,surv=0;
const gun=new T.Group(),gm=grime({vertexColors:true,roughness:.55,metalness:.2},7,.7),gw=grime({vertexColors:true,roughness:.9},6,.85);
const mArm=new T.MeshStandardMaterial({map:TX.arm_d,normalMap:TX.arm_n,roughness:.95});mArm.color.setScalar(1.35);mArm.normalScale.set(1.3,1.3);const armB={value:0};mArm.onBeforeCompile=s=>{s.uniforms.uB=armB;s.uniforms.tN={value:tN};s.vertexShader='varying vec3 vR;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvR=position;');s.fragmentShader='varying vec3 vR;uniform float uB;uniform sampler2D tN;float bl;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
 {float n=texture2D(tN,vR.zy*2.3).r*.6+texture2D(tN,vR.xz*6.).g*.4;bl=smoothstep(.62,.5,n+(1.-uB)*.5)*step(.01,uB);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.13,.008,.005),bl*.85);}`).replace('#include <roughnessmap_fragment>','float roughnessFactor=mix(roughness,.35,bl);')};
{const P=(n,m)=>{const o=new T.Mesh(ME[n],m);o.receiveShadow=true;o.frustumCulled=false;gun.add(o);return o};P('gun',mRif);gun.bolt=P('boltb',mRif);gun.ba=new T.Group();gun.ba.position.y=.052;const q=P('bolta',mRif);q.position.y=-.052;gun.ba.add(q);gun.add(gun.ba);gun.lh=P('armL',mArm);gun.rh=P('armR',mArm)}
cam.add(gun);
// Local coordinates keep wear fixed to the weapon as it cycles.
const firstMetal=mRif.clone();firstMetal.roughness=.76;firstMetal.normalScale.set(1.22,1.22);
firstMetal.onBeforeCompile=s=>{
 s.uniforms.grit={value:tN};
 s.vertexShader='varying vec3 rifleP;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrifleP=position;');
 s.fragmentShader='varying vec3 rifleP;uniform sampler2D grit;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
  vec2 woodUV=vec2((rifleP.y+rifleP.x)*7.,rifleP.z*.7);
  float oil=texture2D(grit,woodUV).g;
  float wear=smoothstep(.64,.82,texture2D(grit,woodUV*vec2(4.,12.)).b);
  diffuseColor.rgb*=.68+.72*oil;
  diffuseColor.rgb+=vec3(.095,.088,.077)*wear;
 `);
};
gun.traverse(o=>{if(o.material===mRif)o.material=firstMetal});
const casings=new T.InstancedMesh(new T.CylinderGeometry(.004,.006,.056,8),new T.MeshStandardMaterial({color:0xb88b41,metalness:.76,roughness:.36}),24);
casings.count=0;casings.frustumCulled=false;sc.add(casings);
let casingId=0;const falling=[];
function eject(){
 const id=casingId++%24;
 casings.count=Math.min(casingId,24);
 falling.push({id,p:gun.localToWorld(V(.025,.065,.028)),v:V(1.7,1.35,.2).applyQuaternion(cam.quaternion),rot:R(6),hit:false});
}
function brass(dt){
 for(let i=falling.length-1;i>=0;i--){
  const a=falling[i],p=a.p;a.v.y-=9.81*dt;p.addScaledVector(a.v,dt);a.rot+=dt*14;
  const h=H(p.x,p.z)+.007;
  if(p.y<h){
   p.y=h;
   if(a.hit)falling.splice(i,1);
   a.hit=true;a.v.multiplyScalar(.34);a.v.y*=-1;
  }
  casings.setMatrixAt(a.id,M4.compose(p,Q.setFromEuler(EU.set(Math.PI/2,a.rot,p.y===h?0:a.rot)),ONE));
  casings.instanceMatrix.needsUpdate=true;
 }
}
function hurt(d){if(state!=1||pl.god)return;pl.hp-=d;red=Math.min(1,red+d/38);trauma(.25);if(pl.hp<=0)die()}
function die(){state=2;surv=clock;pl.fall=.001;conc=1;snd.fade(.35,1);later(2.6,finish)}
function shoot(){if(state!=1||pl.cy>0||pl.rl>0)return;if(!pl.mag){pl.rl=2.6;snd.click(.2);snd.click(1,1800);snd.click(1.5,2200);snd.click(2.2,2900);return}
 pl.mag--;pl.cy=1.25;later(.65,eject);pl.rec=1;trauma(.13);const m=gun.localToWorld(V(0,.045,-.66));muzzle(m,.55);lightAt(m,60);snd.shot(cam.position,true);snd.bolt();
 const d=V(0,0,-1).applyQuaternion(cam.quaternion),sp_=pl.ak>.6?.002:.014;d.x+=R(-sp_,sp_);d.y+=R(-sp_,sp_);const impact=tram&&new T.Raycaster(cam.position,d.clone().normalize(),0,34).intersectObject(tram,false)[0];
 let best,bd=impact?impact.distance:1e9;for(const f of foe)if(!f.dead){const h=f.st=='run'?1.55:1.05,a=f.p.clone().add(V(0,h*.55,0)).sub(cam.position),t=a.dot(d);if(t<1)continue;const q=a.addScaledVector(d,-t);if(Math.hypot(q.x,q.z)<.34+t*(TOUCH?.013:.005)&&Math.abs(q.y)<h*.55+t*.006&&t<bd){bd=t;best=f}}
 if(best)later(bd/700,()=>best.kill(cam.position));else if(impact){const q=impact.point;dust(q.x,q.y,q.z,0,.2,.3,.38)}else for(let t=1;t<90;t+=.6){const q=cam.position.clone().addScaledVector(d,t);if(q.y<H(q.x,q.z)){spurt(q.x,q.z,.7);break}if(Math.abs(q.x)>10.4&&q.y<13){dust(q.x,q.y,q.z,-Math.sign(q.x),.4,0,1);break}}ui()}
const nades=[],ng=new T.Mesh(ME.pgre,mPr('pgre'));
function nade(){if(state!=1||!pl.gr||pl.nt>0)return;pl.gr--;pl.nt=1.4;snd.click(0,1500);const o=ng.clone();o.position.copy(cam.position).add(V(.2,.1,-.3).applyQuaternion(cam.quaternion));sc.add(o);const v=V(0,.42,-1).normalize().applyQuaternion(cam.quaternion).multiplyScalar(17);nades.push({o,v,t:3.2});ui()}
function nUp(dt){for(let i=nades.length-1;i>=0;i--){const n=nades[i];n.t-=dt;n.v.y-=9.8*dt;n.o.position.addScaledVector(n.v,dt);n.o.rotation.x-=dt*n.v.length()*.8;const p=n.o.position,h=H(p.x,p.z)+.05;if(p.y<h){p.y=h;n.v.multiplyScalar(.35);n.v.y=Math.abs(n.v.y)*.6}if(Math.abs(p.x)>10)n.v.x*=-.3;if(n.t<=0){sc.remove(n.o);nades.splice(i,1);boom(p.clone(),.72);for(const k of TK)if(k.g.visible&&k.al&&!k.de&&k.g.position.distanceTo(p)<3)tkDie(k)}}}
const ui=()=>{$('ammo').textContent=(pl.rl>0?'Laden …':pl.mag+' / 5')+' · Granaten '+pl.gr};

/* ---------- Text ---------- */
const VK=[['Köpfe r','k1'],['Ich seh','l1'],['Da vorn','k2'],['Moser!','h1'],['Lass ih','k3'],['Das Hau','w1'],['Flieger','k4'],['Panzer!','w2'],['Wo ist ','k5'],['Einer v','l2'],['Da ist ','w3'],['Tieffli','k6'],['Ich spü','z1'],['Ist es ','z2'],['Im Mant','z3'],['Mir ist','z4'],['Das hör','b1'],['Hör zu.','k7']];
let subT=0,vBusy=0;function say(who,txt,d=3.2,p){const vk=(VK.find(q=>txt.startsWith(q[0]))||[])[1];const s=$('sub');s.textContent='';if(who){const b=document.createElement('b');b.textContent=who+': ';s.append(b)}s.append(txt);subT=d;if(vk)vBusy=now+d+.6;if(p&&!(vk&&snd.speak(vk,p.p||p,vk[0]=='z'||vk=='k7')))snd.voice(p.p||p,p.pt||155,Math.min(8,Math.ceil(txt.length/6)),p.lo?.35:1)}
const M=n=>men.find(m=>m.name==n),yell=(n,t,d)=>{const m=M(n);if(m&&!m.dead&&!m.fin)say(n,t,d,m)};
const hit=(n,s=1)=>{const m=M(n);if(!m||m.dead)return;const x=m.p.x+(m.p.x>pl.x?.9:-.9),z=m.p.z-1.4;shell(x,z,s,()=>{m.kill(V(x,0,z),R(5,7))},1.1)};

/* ---------- Ablauf ---------- */
let foeMax=0,barr=0,ev=[],bT=0,mgT=0,bkT=9;
const SCRIPT=()=>[
[.5,()=>say('','Stalingrad, Dezember 1942',4)],
[5,()=>yell('Krüger','Köpfe runter! Die Artillerie schießt sich ein!')],
[8,()=>{barr=.5;shell(-4,-34,1.1)}],[10.5,()=>shell(5,-24,1.2)],
[13,()=>yell('Lenz','Ich seh nichts. Ich seh überhaupt nichts!')],
[15.5,()=>shell(-3.5,-11,1.3)],[18,()=>{foeMax=6;snd.roar(V(0,2,-45));yell('Krüger','Da vorn! Sie kommen!')}],
[27,()=>hit('Moser',1.05)],[29.8,()=>yell('Hartl','Moser! Moser!',2.4)],[33,()=>yell('Krüger','Lass ihn! Bleib unten!')],
[41,()=>shell(10.8,-15,1.7,()=>{collapse(R2,-23,-12,-1)},1.5)],[42,()=>barr=.8],[45.5,()=>yell('Weber','Das Haus kommt runter!')],
[56,()=>yell('Krüger','Flieger! Das sind unsere!')],[57,()=>stukaRun(V(1.5,0,-46))],[66,()=>{foeMax=8}],
[72,()=>{T34.g.visible=true;T34.g.position.set(-2.5,0,-78);T34.yaw=Math.PI;T34.sp=2.6;T34.aim=V(-11,6,-3)}],[75,()=>yell('Weber','Panzer! T-34, die Straße runter!')],
[84,()=>{tkFire(T34,V(-10.2,5,-6),()=>{collapse(L1,-10.5,1.5,1);later(.9,()=>{M('Hartl')?.kill(V(-9,0,-3),4);conc=Math.max(conc,.55);lens=1})})}],
[89,()=>say('','Staub. Du schmeckst Ziegel und Eisen.',3.5)],[93,()=>yell('Krüger','Wo ist Hartl? Hartl!')],
[97,()=>{T34.aim=V(6,1,-3);foeMax=9}],[101,()=>tkFire(T34,V(6.4,0,-2.6))],
[104,()=>{P4.g.visible=true;P4.g.position.set(17,0,-10.4);P4.yaw=Math.PI/2;P4.sp=3.2;P4.aim=T34.g.position}],[106,()=>yell('Lenz','Einer von uns! Da, rechts!')],
[108.2,()=>P4.sp=0],[111,()=>tkFire(P4,T34.g.position.clone().add(V(2.3,.2,1)))],[113.5,()=>T34.aim=P4.g.position],
[117,()=>tkFire(T34,P4.g.position.clone().add(V(0,1.4,0)),()=>tkDie(P4))],[120,()=>yell('Weber','Da ist noch einer drin …',3)],
[126,()=>yell('Krüger','Tiefflieger! In Deckung!')],[127,()=>strafe(3.6,()=>{M('Weber')?.kill(V(4,0,-5),2.5);M('Pichler')?.kill(V(6,0,-5),2);const l=M('Lenz');if(l&&!l.dead){l.st='sit';l.p.set(2.5,0,1.25);l.yaw=Math.PI-.35;l.r.visible=false;snd.cry(l.p,1.1)}barr=.4;foeMax=5})],
[133,()=>say('Lenz','Ich spür meine Beine nicht.',3.6,Object.assign(M('Lenz'),{lo:1,pt:190}))],[139,()=>say('Lenz','Ist es schlimm? Sag, dass es nicht schlimm ist.',4.2,M('Lenz'))],
[147,()=>{armB.value=.45;say('Lenz','Im Mantel ist ein Brief. Für meine Mutter.',4.4,M('Lenz'))}],[155,()=>{say('Lenz','Mir ist gar nicht mehr kalt.',4.2,M('Lenz'))}],[162,()=>{const l=M('Lenz');l.fin=now;armB.value=.8;stain(l.p.x,l.p.z,.7);roll();snd.heart(.8)}],[166,()=>say('','Er war neunzehn.',4)],
[172,()=>{barr=1;foeMax=10;snd.roar(V(0,2,-40));stukaRun(T34.g.position.clone(),()=>tkDie(T34))}],[183,()=>shell(-10.8,-26,1.9,()=>collapse(L2,-34,-17,1),1.6)],
[192,()=>{T34b.g.visible=true;T34b.g.position.set(3,0,-74);T34b.yaw=Math.PI;T34b.sp=3.4;T34b.aim=V(8,1,0)}],[197,()=>yell('Brandt','Das hört nicht auf. Das hört nie auf!')],
[203,()=>tkFire(T34b,V(8.4,0,-1),()=>M('Brandt')?.kill(V(8.4,0,-1.6),6))],[209,()=>{yell('Krüger','Hör zu. Wenn ich falle, geh nach hinten. Geh einfach.',5.2);barr=1.5}],
[216,()=>hit('Krüger',1.15)],[222,()=>say('','Es ist niemand mehr da.',4)],[228,()=>{barr=2.2;tkFire(T34b,V(10.4,4,2),()=>collapse(R1,-6,6,-1))}],
[239,()=>{barr=0;snd.whistle(V(pl.x,2,pl.z-2),3.2)}],[242.2,()=>{boom(V(pl.x+.6,0,pl.z-2.6),1.7);pl.hp=0;state==1&&die()}]];
function reset(){for(const m of[...men,...foe])sc.remove(m.g);men=NAMES.map(([n,a,x])=>{const m=new Sol(true,x,1.25+R(-.1,.15),n);m.age=a;m.pt=n=='Krüger'?120:R(150,185);return m});foe=[]}
function finish(){state=3;$('hud').style.opacity=0;$('black').style.transition='opacity 5s';$('black').style.opacity=1;snd.fade(0,2.2);
 const m=Math.floor(surv/60),s=String(Math.floor(surv%60)).padStart(2,'0'),e=$('end');e.innerHTML='';const L=[surv>238?'Von deiner Gruppe hat niemand diesen Tag überlebt.':`Du hast ${m}:${s} Minuten überlebt.`,'Rund 300.000 Soldaten wurden im Kessel von Stalingrad eingeschlossen. Etwa 6.000 kehrten nach Jahren der Gefangenschaft heim.','Auf sowjetischer Seite wurden über eine Million Menschen getötet, verwundet oder vermisst. Dazu kamen Zehntausende Zivilisten, die in der Stadt geblieben waren.'];
 L.forEach((t,i)=>{const p=document.createElement('p');p.textContent=t;e.append(p);setTimeout(()=>p.className='s',4500+i*3600)});const b=document.createElement('button');b.textContent='Noch einmal';b.onclick=()=>location.reload();e.append(b);setTimeout(()=>b.className='s',16000);setTimeout(()=>e.style.display='flex',4300)}
const FIRES=[V(-9.6,1,-24),V(9.8,1.2,-52),V(12,5,-30),V(-12.5,8,-44)];
function ai(dt){const live=foe.filter(f=>!f.dead).length;if(live<foeMax&&R()<dt*.9){const f=new Sol(false,R(-7.5,7.5),R(-74,-56));f.stopz=R(-46,-34);foe.push(f);if(foe.length>22){const i=foe.findIndex(q=>q.dead>8);if(i>=0)sc.remove(foe.splice(i,1)[0].g)}}
 for(const f of foe){if(!f.dead){if(f.st=='run'){f.p.z+=dt*4.1;f.p.x+=Math.sin(f.c+now*.7)*dt*.9;f.p.x=cl(f.p.x,-8,8);
 if(tram&&f.p.z>-24&&f.p.z<-8)f.p.x=Math.max(f.p.x,mix(-8,-4.35+(f.p.z+14)*.37,ss(-24,-18,f.p.z)));
 f.yaw=Math.PI+Math.sin(f.c+now*.7)*.2;if(f.p.z>f.stopz){f.st='hold';f.act=R(.8,2);f.n=2+(R()*3|0);f.want=0}}
   else if((f.act-=dt)<0){if(f.want<.5){f.want=1;f.act=R(.6,1.2)}else if(f.n-->0){f.fire();f.act=R(.7,1.6);const d=f.p.z-pl.z;if(state==1){const exp=pl.dk>.6?.02:.17;if(R()<.5)snd.crack();if(R()<exp*cl(1.5+d/60,.4,1.4))hurt(R(9,17));else if(R()<.4)spurt(pl.x+R(-2.5,2.5),R(-1.2,-.3),.9)}}else{f.want=0;if(f.p.z<-14){f.stopz=f.p.z+R(6,13);f.st='run'}else{f.act=R(1.5,3);f.n=3}}}}
  f.pose(dt)}
 for(const m of men){if(!m.dead&&m.st=='cover'&&(m.act-=dt)<0){if(!m.want){m.want=1;m.act=R(.7,1.3);m.n=1+(R()*2|0)}else if(m.n-->0&&live){m.fire();m.act=R(1.1,1.9);const q=foe.filter(f=>!f.dead&&f.p.z>-40);if(q.length&&R()<.13)q[R()*q.length|0].kill(m.p)}else{m.want=0;m.act=R(1.2,3.6)}}if(!m.dead&&trm>.6&&m.st=='cover'){m.want=0;m.act=Math.max(m.act,1)}m.pose(dt)}}

/* ---------- Spiegelungen: die echte Straße als Umgebung ---------- */
let envT=null,envQ=0;const cubeRT=new T.WebGLCubeRenderTarget(256,{type:T.HalfFloatType,generateMipmaps:false}),cubeC=new T.CubeCamera(.1,320,cubeRT),pmr=new T.PMREMGenerator(ren);
function envUp(){const hid=[gun,snow,pm];hid.forEach(o=>o.visible=false);const e=sc.environment;sc.environment=null;cubeC.position.set(0,2.6,-1);sky.position.set(0,0,0);ren.shadowMap.needsUpdate=true;cubeC.update(ren,sc);hid.forEach(o=>o.visible=true);const t=pmr.fromCubemap(cubeRT.texture);sc.environment=t.texture;sc.environmentIntensity=.95;if(envT)envT.dispose();envT=t}
/* ---------- Bild-Endstufe ---------- */
const rt=(w,h,s=0,d=false)=>new T.WebGLRenderTarget(w,h,{type:T.HalfFloatType,samples:s,depthBuffer:d});const mkA=(w,h)=>{const t=rt(w,h,4,true);t.depthTexture=new T.DepthTexture(w,h,T.UnsignedIntType);return t};let A0=mkA(4,4),b1=rt(4,4),b2=rt(4,4),ao=rt(4,4),gr=rt(4,4),ao2=rt(4,4);
const fs=new T.Scene(),fc=new T.OrthographicCamera(-1,1,1,-1,0,1),fq=new T.Mesh(new T.PlaneGeometry(2,2));fs.add(fq);
const sm=(u,f)=>new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:u,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 u;'+f});
const mBr=sm({m:{value:null}},'uniform sampler2D m;void main(){vec3 c=min(texture2D(m,u).rgb,vec3(8.));float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.75,1.8,l),1.);}');
const mBl=sm({m:{value:null},d:{value:new T.Vector2()}},'uniform sampler2D m;uniform vec2 d;void main(){vec3 c=vec3(0.);float w=0.;for(int i=-5;i<=5;i++){float k=exp(-float(i*i)*.09);c+=texture2D(m,u+d*float(i)).rgb*k;w+=k;}gl_FragColor=vec4(c/w,1.);}');
const mAO=sm({d:{value:null},n:{value:tN},pi:{value:new T.Matrix4()},px:{value:new T.Vector2()},pj:{value:1}},`uniform sampler2D d,n;uniform mat4 pi;uniform vec2 px;uniform float pj;
 vec3 P(vec2 q){vec4 v=pi*vec4(vec3(q,texture2D(d,q).r)*2.-1.,1.);return v.xyz/v.w;}
 void main(){vec3 p=P(u);float z=-p.z;if(z>34.){gl_FragColor=vec4(1.);return;}
 vec3 a=P(u+vec2(px.x,0.))-p,b=p-P(u-vec2(px.x,0.)),c=P(u+vec2(0.,px.y))-p,e=p-P(u-vec2(0.,px.y));vec3 N=normalize(cross(abs(a.z)<abs(b.z)?a:b,abs(c.z)<abs(e.z)?c:e));
 float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),o=0.,R=z<1.3?.09:.75;
 for(int i=0;i<12;i++){float f=(float(i)+j)/12.,t=float(i)*2.4+j*6.283;vec2 q=u+vec2(cos(t)*px.x/px.y,sin(t))*f*min(.16,R*pj/z);vec3 v=P(q)-p;float l=length(v)+1e-4;o+=max(0.,dot(N,v)/l-.09)*smoothstep(R*1.6,R*.3,l);}
 o=1.-clamp(o/12.*2.5,0.,.88);gl_FragColor=vec4(mix(o,1.,smoothstep(12.,34.,z)));}`);
const mGR=sm({m:{value:null},d:{value:null},s:{value:new T.Vector3()}},`uniform sampler2D m,d;uniform vec3 s;void main(){vec3 c=vec3(0.);vec2 q=u,e=(s.xy-u)/22.*.85;float w=1.;for(int i=0;i<22;i++){q+=e;float k=step(.99999,texture2D(d,q).r);vec3 h=texture2D(m,q).rgb;c+=max(h-.42,0.)*k*w*step(0.,q.x)*step(q.x,1.)*step(q.y,1.);w*=.955;}gl_FragColor=vec4(c/22.*s.z,1.);}`);
const mAB=sm({m:{value:null},px:{value:new T.Vector2()}},'uniform sampler2D m;uniform vec2 px;void main(){float o=0.;for(int x=-1;x<=2;x++)for(int y=-1;y<=2;y++)o+=texture2D(m,u+(vec2(float(x),float(y))-.5)*px).r;gl_FragColor=vec4(o/16.);}');
const mF=sm({ao:{value:null},gr:{value:null},m:{value:null},b:{value:null},n:{value:tN},t:{value:0},co:{value:0},le:{value:0},re:{value:0},as:{value:1},ea:{value:0}},`uniform sampler2D m,b,n,ao,gr;uniform float t,co,le,re,as,ea;
 vec3 S(vec2 p){return texture2D(m,p).rgb;}float hh(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
 void main(){vec2 c=u-.5;float r=length(c*vec2(as,1.)*.8);vec2 w=vec2(sin(t*2.3+u.y*5.),cos(t*1.9+u.x*4.))*.007*co;vec2 p=u+w;float ca=.00013+.003*co;vec3 k;
 k=vec3(S(p+c*ca*2.).r,S(p).g,S(p-c*ca*2.).b);if(co>.02){vec2 o=vec2(.022*co+.004*sin(t*1.4),.006*co);vec3 q=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.785;q+=S(p+vec2(cos(a),sin(a))*.0085*co+o*(mod(float(i),2.)-.5));}k=mix(k,q/8.,min(1.,co*1.5));}
 k*=mix(texture2D(ao,p).r,1.,smoothstep(1.2,3.,dot(k,vec3(.33))));k+=texture2D(b,p).rgb*(.55+co*.5)+texture2D(gr,p).rgb*vec3(1.,.8,.58)*1.5;
 vec2 du=mat2(.8,.6,-.6,.8)*u*vec2(as,1.);vec3 d1=texture2D(n,du*.31).rgb,d2=texture2D(n,du*.77+.3).rgb;float di=smoothstep(.68-.17*le,.74-.12*le,d2.g*.6+d1.b*.2+r*.32)*le;k=mix(k,k*.12+vec3(.02,.016,.012),di*.88);
 k*=1.25;k=(k*(2.51*k+.03))/(k*(2.43*k+.59)+.14);float l=dot(k,vec3(.3,.59,.11));k=mix(vec3(l),k,.74-.45*co);k=mix(k*vec3(.83,.97,1.11),k*vec3(1.04,1.,.95),smoothstep(.1,.7,l));
 {vec3 z1=texture2D(n,du*.9+.17).rgb,z2=texture2D(n,du*.23+.6).rgb;float bs=smoothstep(.74-.2*re,.77-.19*re,z1.g*.62+z2.r*.2+r*.34)*step(.05,re);k=mix(k,vec3(.2,.012,.008)*(.35+l*1.2),bs*.86);}
 k*=1.-smoothstep(.34,.92,r)*(.72+.2*ea);k=mix(k,vec3(.16,.01,.006),re*smoothstep(.16,.75,r+.1*d1.r)*.85);
 k=pow(max(k,0.),vec3(1./2.2));k+=(hh(u*917.+fract(t)*13.)-.5)*.028;gl_FragColor=vec4(k,1.);}`);
let dpr=1;function size(){const w=innerWidth,h=innerHeight;ren.setPixelRatio(1);const W=Math.round(w*dpr),Hh=Math.round(h*dpr);ren.setSize(W,Hh,false);A0.setSize(W,Hh);b1.setSize(W>>2,Hh>>2);b2.setSize(W>>2,Hh>>2);gr.setSize(W>>2,Hh>>2);ao.setSize(W>>1,Hh>>1);ao2.setSize(W>>1,Hh>>1);cam.aspect=w/h;cam.updateProjectionMatrix();mF.uniforms.as.value=w/h;snow.material.uniforms.px.value=Hh/110*1.0}
const maxDpr=Math.min(devicePixelRatio||1,TOUCH?1.35:1.5);dpr=maxDpr;size();addEventListener('resize',size);
let shf=0,fxOn=true,fxWas=true;const AOs=.5;ren.shadowMap.autoUpdate=false;function draw(){if(envQ<0){envQ=0;envUp()}ren.shadowMap.needsUpdate=(shf++%2)==0;ren.setRenderTarget(A0);ren.render(sc,cam);const p=(m,t)=>{fq.material=m;ren.setRenderTarget(t);ren.render(fs,fc)};if(fxOn!==fxWas){fxWas=fxOn;if(!fxOn){const c=new T.Color();ren.getClearColor(c);ren.setClearColor(0xffffff,1);ren.setRenderTarget(ao);ren.clear();ren.setClearColor(0,1);ren.setRenderTarget(gr);ren.clear();ren.setClearColor(c,1)}}
 if(fxOn){const U=mAO.uniforms;U.d.value=A0.depthTexture;U.pi.value.copy(cam.projectionMatrixInverse);U.px.value.set(1/ao.width,1/ao.height);U.pj.value=.5/Math.tan(cam.fov*Math.PI/360);p(mAO,ao2);mAB.uniforms.m.value=ao2.texture;mAB.uniforms.px.value.set(1/ao.width,1/ao.height);p(mAB,ao);
  const v=V(-34,34,-52).normalize().multiplyScalar(200).add(cam.position).project(cam),f=V(-34,34,-52).normalize().dot(V(0,0,-1).applyQuaternion(cam.quaternion));mGR.uniforms.m.value=A0.texture;mGR.uniforms.d.value=A0.depthTexture;mGR.uniforms.s.value.set(v.x*.5+.5,v.y*.5+.5,f>0?ss(.15,.7,f):0);p(mGR,gr)}
 mBr.uniforms.m.value=A0.texture;p(mBr,b1);for(const s of[1,2.4]){mBl.uniforms.m.value=b1.texture;mBl.uniforms.d.value.set(s/b1.width,0);p(mBl,b2);mBl.uniforms.m.value=b2.texture;mBl.uniforms.d.value.set(0,s/b1.height);p(mBl,b1)}
 const U=mF.uniforms;U.m.value=A0.texture;U.b.value=b1.texture;U.ao.value=ao.texture;U.gr.value=gr.texture;U.t.value=now%100;U.co.value=conc;U.le.value=lens;U.re.value=red;p(mF,null)}

/* ---------- Schleife ---------- */
let hb=0,bre=0;const keys={};
function step(dt){now+=dt;if(envQ>0&&(envQ-=dt)<=0)envQ=-1;if(state==1){const f=V(0,0,-1).applyQuaternion(cam.quaternion);aimF=0;for(const q of foe)if(!q.dead){const d=q.p.clone().add(V(0,1,0)).sub(cam.position),l=d.length();if(d.divideScalar(l).dot(f)>1-.0009-.02/l){aimF=1;break}}}for(let i=tq.length-1;i>=0;i--)if((tq[i][0]-=dt)<=0){const f=tq[i][1];tq.splice(i,1);f()}
 if(state==1){clock+=dt;while(ev.length&&ev[0][0]<=clock)ev.shift()[1]();if(barr&&(bT-=dt)<0){bT=R(1.2,4)/barr;let x,z;do{x=R(-9,9);z=R(-60,-5)}while(Math.hypot(x-pl.x,z-pl.z)<7.5);shell(x,z,R(.8,1.4))}if((bkT-=dt)<0){bkT=R(3.5,8);if(now>vBusy){const q=men.filter(m=>!m.dead&&!m.fin&&m.st=='cover'),far=R()<.45,o=far||!q.length?V(R(-16,16),1,R(2,14)):q[R()*q.length|0].p;snd.speak(['g1','g2','g3','g4','g5','g6','g1',far&&clock>60?'g7':'g3'][R()*8|0],o)}}if((mgT-=dt)<0){mgT=R(1.5,5);const p=V(R(-40,40),4,R(-90,-40));R()<.6?snd.mg(p,6+R(6)|0,R(.06,.11)):snd.boom(p,R(.5,1.1));if(R()<.5)skyF=Math.min(1,skyF+.25)}
  pl.hp=Math.min(100,pl.hp+dt*3.4)}
 subT-=dt;if(subT<0)$('sub').textContent='';
 /* Bewegung */
 let mx=pl.mx+(keys.KeyD?1:0)-(keys.KeyA?1:0),mz=pl.mz+(keys.KeyS?1:0)-(keys.KeyW?1:0);const ml=Math.hypot(mx,mz);if(ml>1){mx/=ml;mz/=ml}
 pl.dk=mix(pl.dk,pl.duck||keys.KeyC?1:0,1-Math.exp(-dt*8));pl.ak=mix(pl.ak,pl.aim&&!(pl.rl>0)&&pl.cy<.9?1:0,1-Math.exp(-dt*10));
 if(state==1){const s=2.9*(1-.55*pl.dk)*(1-.4*pl.ak)*dt,c=Math.cos(pl.yaw),n=Math.sin(pl.yaw);pl.x=cl(pl.x+(mx*c+mz*n)*s,-8.8,8.8);pl.z=cl(pl.z+(mz*c-mx*n)*s,1.35,12);pl.bob+=ml?dt*8.5*(1-.4*pl.dk):0;for(const m of men)if(!m.dead){const dx=pl.x-m.p.x,dz=pl.z-m.p.z,d=Math.hypot(dx,dz);if(d<.65&&d>0){pl.x+=dx/d*(.65-d);pl.z+=dz/d*(.65-d)}}}
 if(pl.fall)pl.fall+=dt;const fk=pl.fall?ss(0,1.3,pl.fall):0;
 trm=Math.max(0,trm-dt*.85);const sh=trm*trm,nz=(a,f)=>(vn(now*f+a*37,a*9,9999,3)-.5)*2;
 const ey=mix(mix(1.62,.82,pl.dk),.24,fk)+Math.sin(pl.bob)*.028+Math.sin(now*1.6)*.006;pl.ey=mix(pl.ey??ey,H(pl.x,pl.z)+ey,1-Math.exp(-dt*14));
 cam.position.set(pl.x+nz(1,13)*sh*.12+Math.cos(pl.bob*.5)*.014,pl.ey+nz(2,14)*sh*.12,pl.z+nz(3,12)*sh*.09);
 cam.rotation.set(cl(pl.pitch+nz(4,15)*sh*.075+pl.rec*.02+fk*.32,-1.3,1.3),pl.yaw+nz(5,13)*sh*.06,nz(6,12)*sh*.09+Math.sin(now*.9)*.012*conc*4+fk*1.05);
 const fv=mix(68,46,pl.ak);if(Math.abs(cam.fov-fv)>.05){cam.fov=fv;cam.updateProjectionMatrix()}
 /* Waffe */
 pl.cy=Math.max(0,pl.cy-dt);pl.nt=Math.max(0,(pl.nt||0)-dt);pl.rec*=Math.exp(-dt*9);if(pl.rl>0){pl.rl-=dt;if(pl.rl<=0){pl.mag=5;ui()}else ui()}
 const a=pl.ak,cyc=pl.cy>0&&pl.cy<.95?Math.sin((.95-pl.cy)/.95*Math.PI):0,rl=pl.rl>0?Math.sin(cl(pl.rl/2.6)*Math.PI):0,sw=1-a*.8;
 gun.position.set(mix(.125,0,a)+Math.cos(pl.bob*.5)*.012*sw+nz(7,.35)*.007*sw,mix(-.185,-.0815,a)+Math.abs(Math.sin(pl.bob*.5))*-.014*sw+Math.sin(now*1.6)*.003-rl*.09-cyc*.018-fk*.6-(pl.nt>.7?.3*Math.sin((pl.nt-.7)/.7*Math.PI):0),mix(-.33,-.40,a)+pl.rec*.06);
 gun.rotation.set(pl.rec*.075+rl*.35-cyc*.03+nz(8,.4)*.008*sw,mix(.035,0,a)+rl*.25+nz(9,.3)*.008*sw,cyc*-.16-rl*.35);
 {const c=pl.cy>0&&pl.cy<1?(1-pl.cy):0,rot=c?ss(.05,.2,c)-ss(.75,.92,c):0,sl=c?ss(.2,.42,c)-ss(.52,.75,c):0,hm=c?ss(0,.1,c)-ss(.88,1,c):0;gun.bolt.position.z=sl*.085;gun.ba.position.z=sl*.085;gun.ba.rotation.z=rot*1.25;const lo=pl.ak*(1-hm);gun.rh.position.set(hm*.03+lo*.03,hm*.03+rot*.02-lo*.055,-hm*.11+sl*.085+lo*.03);gun.rh.rotation.set(0,hm*.12,hm*.12)}gun.visible=fk<.8;
 /* Welt */
 ai(dt);for(const k of TK)tkUp(k,dt);if(T34.al&&T34.g.position.z>-30)T34.sp=0;if(T34b.al&&T34b.g.position.z>-19)T34b.sp=0;
 brass(dt);airUp(dt);nUp(dt);dynUp(dt);chUp(dt);trUp(dt);
 for(const f of FIRES){if(R()<dt*11)sp(f.x+R(-.8,.8),f.y+R(.5),f.z+R(-.8,.8),0,R(1.4,3),0,R(.5,.9),.5,R(.7,1.2),[3.2,1.25,.28],.65,{ad:.9,t:1});if(R()<dt*2.6)sp(f.x,f.y+1.6,f.z,R(-.2,.3),R(1.2,2.4),0,R(7,12),.9,R(4,7),[.06,.055,.052],.65,{dr:.15});if(R()<dt*2)sp(f.x,f.y+1,f.z,R(-.6,.8),R(1,3.4),R(-.5,.5),R(1,2.6),.03,.02,[7,2.6,.6],1,{ad:1,t:2,dr:.3})}
 if(R()<dt*.92)sp(-6.3,2.45,-13.8,.22,R(.84,1.45),-.17,R(5,9),.43,R(2.3,3.9),[.044,.041,.039],.55,{dr:.065,fi:.18});
 if(R()<dt*1.3)sp(cam.position.x+R(-14,14),R(.4,2.4),R(-50,2),R(.2,.8),.05,0,R(9,14),3,R(6,9),[.34,.325,.305],.2,{fi:.4});
 if(state==1&&(bre-=dt)<0){bre=mix(3.4,1.9,cl(conc+(100-pl.hp)/100));snd.breath(.35+conc*.5);const q=V(0,-.11,-.38).applyQuaternion(cam.quaternion).add(cam.position);later(1,()=>{for(let i=0;i<4;i++)sp(q.x,q.y,q.z,R(-.1,.1),.12,-.45,1.3,.08,.42,[.6,.62,.65],.12,{fi:.3})})}
 if(state==1&&(pl.hp<62||conc>.35)&&(hb-=dt)<0){hb=.72;snd.heart(cl(.35+(100-pl.hp)/90))}
 pUp(dt);PL[2].position.copy(FIRES[0]).add(V(1.4,1,0));PL[2].intensity=48+nz(11,9)*26;PL[3].position.copy(P4.al?FIRES[1]:P4.g.position).add(V(-1,2.4,0));PL[3].intensity=70+nz(12,8)*34;for(const i of[0,1]){PL[i].intensity=flash[i];flash[i]*=Math.exp(-dt*11)}
 conc*=Math.exp(-dt*.42);if(conc<.01)conc=0;lens*=Math.exp(-dt*.16);red=Math.max(state==1?cl((55-pl.hp)/75):state>1?.5:0,red-dt*.7);skyF*=Math.exp(-dt*6);sky.material.uniforms.t.value=now;sky.material.uniforms.fl.value=skyF;sky.position.copy(cam.position);snow.material.uniforms.t.value=now;snow.material.uniforms.c.value.copy(cam.position);
 snd.tick(conc,T34.g.visible&&T34.al?T34.g.position:T34b.g.visible&&T34b.al?T34b.g.position:0,P4.g.visible&&P4.al?P4.g.position:0)}

/* ---------- Eingabe ---------- */
let aimF=0;const tch={},look=(dx,dy)=>{const k=(TOUCH?.0046:.0036)*(1-.5*pl.ak)*(aimF?.55:1);pl.yaw-=dx*k;pl.pitch=cl(pl.pitch-dy*k,-1.1,1.1)};
const btn=(id,dn,up)=>{const e=$(id);e.addEventListener('pointerdown',v=>{v.preventDefault();v.stopPropagation();e.setPointerCapture(v.pointerId);tch[v.pointerId]={x:v.clientX,y:v.clientY,k:'look'};dn(e)});const u=v=>{delete tch[v.pointerId];up&&up(e)};e.addEventListener('pointerup',u);e.addEventListener('pointercancel',u);e.addEventListener('pointermove',v=>{const t=tch[v.pointerId];if(t){look(v.clientX-t.x,v.clientY-t.y);t.x=v.clientX;t.y=v.clientY}})};
btn('bF',e=>{e.classList.add('on');shoot()},e=>e.classList.remove('on'));btn('bA',e=>{pl.aim=!pl.aim;e.classList.toggle('on',pl.aim)});btn('bD',e=>{pl.duck=!pl.duck;e.classList.toggle('on',pl.duck)});btn('bG',nade);
cv.addEventListener('pointerdown',e=>{if(state!=1)return;if(e.pointerType=='mouse'){if(e.button==2)pl.aim=1;else if(document.pointerLockElement)shoot();else{try{const r=cv.requestPointerLock();r&&r.catch&&r.catch(()=>{})}catch(_){}shoot();tch[e.pointerId]={x:e.clientX,y:e.clientY,k:'look'}}return}
 const l=e.clientX<innerWidth*.42;tch[e.pointerId]={x:e.clientX,y:e.clientY,x0:e.clientX,y0:e.clientY,t0:performance.now(),k:l?'mv':'look'};if(l){const s=$('stick');s.style.cssText=`display:block;left:${e.clientX}px;top:${e.clientY}px`}});
addEventListener('pointermove',e=>{if(document.pointerLockElement){look(e.movementX*.6,e.movementY*.6);return}const t=tch[e.pointerId];if(!t||e.target.classList?.contains('b'))return;const dx=e.clientX-t.x,dy=e.clientY-t.y;if(t.k=='mv'){const l=Math.max(1,Math.hypot(dx,dy)/52);pl.mx=dx/52/l;pl.mz=dy/52/l;$('stick').firstChild.style.transform=`translate(${dx/l}px,${dy/l}px)`}else{look(dx,dy);t.x=e.clientX;t.y=e.clientY}});
for(const n of['pointerup','pointercancel'])addEventListener(n,e=>{if(e.pointerType=='mouse'&&e.button==2)pl.aim=0;const t=tch[e.pointerId];if(t&&t.k=='mv'){pl.mx=pl.mz=0;$('stick').style.display='none';$('stick').firstChild.style.transform=''}if(n=='pointerup'&&t&&t.k=='look'&&t.t0&&performance.now()-t.t0<200&&Math.hypot(e.clientX-t.x0,e.clientY-t.y0)<12)shoot();delete tch[e.pointerId]});
addEventListener('contextmenu',e=>e.preventDefault());for(const n of['touchmove','gesturestart'])document.addEventListener(n,e=>e.preventDefault(),{passive:false});
addEventListener('keydown',e=>{keys[e.code]=1;if(state!=1)return;if(e.code=='Space'){e.preventDefault();shoot()}if(e.code=='KeyG')nade();if(e.code=='KeyR'&&pl.mag<5&&pl.rl<=0){pl.mag=0;shoot()}});addEventListener('keyup',e=>keys[e.code]=0);
function begin(){if(state)return;snd.init();state=1;clock=0;ev=SCRIPT();pl.yaw=0;pl.pitch=-.02;$('start').style.opacity=0;$('start').style.pointerEvents='none';$('hud').style.opacity=1;roll();ui()}
const warning=document.querySelector('#start .k');
if(warning)warning.innerHTML=warning.innerHTML.replace('mit lautem Beschuss und Lichtblitzen','mit abgetrennten Gliedmaßen, lautem Beschuss und Lichtblitzen');
$('go').onclick=begin;

reset();let last=0,ac=0,an=0,on=true;
function frame(t){requestAnimationFrame(frame);if(!on||document.hidden){last=t;return}const raw=(t-last)/1000;last=t;const dt=cl(raw,.001,.05);if(!state){pl.yaw=Math.sin(now*.12)*.28;pl.pitch=.05}
 step(dt);draw();adapt(raw)}
// Slow recovery and a dead band keep temporary shock effects from ratcheting quality down.
let good=0;
function adapt(raw){
 if(raw<=0||raw>.5||document.hidden)return;
 ac+=raw;if(++an<75)return;
 const f=ac/an;ac=an=0;const old=dpr;
 if(f>.038){
  good=0;
  if(dpr>.96)dpr=Math.max(.96,dpr*.89);
  else if(fxOn)fxOn=false;
  else dpr=Math.max(.74,dpr*.89);
 }else if(f<.0345){
  if(++good>=(f<.028?2:5)){
   good=0;
   if(dpr<.96)dpr=Math.min(.96,dpr+.11);
   else if(!fxOn)fxOn=true;
   else dpr=Math.min(maxDpr,dpr+.1);
  }
 }else good=0;
 if(dpr!==old)size();
}
step(.016);envUp();draw();$('go').disabled=false;$('go').textContent='Beginnen';requestAnimationFrame(t=>{last=t;frame(t)});
window.KESSEL={step,draw,begin,pl,run(v){on=v},get clock(){return clock},get state(){return state},get info(){return ren.info.render},men:()=>men,foe:()=>foe};
