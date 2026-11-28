// Island atmosphere. A shared tile supplies cloud cover, small waves and beach grain.
import * as THREE from 'three';

export function createIslandClimate({scene, camera, ocean, terrain, sunlight, fill, state, ambient, thunder}: any) {
  const n = 128, pixels = new Uint8Array(n*n*4);
  let seed = 941;
  function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
  const fields = [4,8,16,32,64].map(size => ({size, grid:Float32Array.from({length:size*size}, random)}));
  const blend = (a,b,x) => a+(b-a)*x;
  function noise(f,x,y) {
    const s=f.size, a=x*s/n, b=y*s/n, i=Math.floor(a), j=Math.floor(b);
    let u=a-i,v=b-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
    const get=(p,q)=>f.grid[(q%s)*s+(p%s)];
    return blend(blend(get(i,j),get(i+1,j),u),blend(get(i,j+1),get(i+1,j+1),u),v);
  }
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=(y*n+x)*4, cloud=fields.reduce((v,f,k)=>v+noise(f,x,y)*[.42,.28,.17,.09,.04][k],0);
    pixels[i]=cloud*255; pixels[i+1]=noise(fields[3],x,y)*255; pixels[i+2]=random()*255; pixels[i+3]=255;
  }
  const tile=new THREE.DataTexture(pixels,n,n,THREE.RGBAFormat);
  tile.wrapS=tile.wrapT=THREE.RepeatWrapping; tile.magFilter=THREE.LinearFilter;
  tile.minFilter=THREE.LinearMipmapLinearFilter; tile.generateMipmaps=true; tile.needsUpdate=true;
  const u={uTile:{value:tile},uTime:{value:0},uStorm:{value:0},uMist:{value:0},uDay:{value:1},
    uSun:{value:new THREE.Vector3()},uHorizon:{value:new THREE.Color()},uFlash:{value:0},uDusk:{value:0}};
  const sky=new THREE.Mesh(new THREE.SphereGeometry(390,24,12),new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, uniforms:u,
    vertexShader:'varying vec3 ray;void main(){ray=normalize(mat3(modelMatrix)*position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
    uniform sampler2D uTile; uniform vec3 uHorizon,uSun; uniform float uTime,uDay,uStorm,uMist,uFlash,uDusk;
    varying vec3 ray;
    void main(){
      vec3 d=normalize(ray); float h=max(d.y,0.);
      vec3 zenith=mix(vec3(.025,.055,.115),vec3(.16,.50,.72),uDay);
      zenith=mix(zenith,vec3(.20,.27,.32)*(.40+.60*uDay),uStorm);
      vec3 col=mix(uHorizon,zenith,smoothstep(-.04,.80,h));
      float west=max(dot(normalize(d.xz+vec2(.0001)),normalize(uSun.xz+vec2(.0001))),0.);
      col=mix(col,vec3(.96,.39,.16),uDusk*west*.42*exp(-h*5.));
      col=mix(col,vec3(.43,.30,.54),uDusk*.30*(1.-west)*exp(-h*3.));
      float sd=max(dot(d,normalize(uSun)),0.); float sunDisc=smoothstep(.999965,.999985,sd); float sunHalo=pow(sd,150.)*.035+pow(sd,48.)*.012; col+=vec3(1.,.88,.66)*(sunDisc*.95+sunHalo)*(1.-uStorm*.96);
      vec3 moon=normalize(vec3(-uSun.x,-uSun.y,-uSun.z));
      float lunar=dot(d,moon);
      float moonlight=smoothstep(.999965,.999985,lunar)+.045*pow(max(lunar,0.),150.);
      vec2 stars=d.xz/(1.+max(d.y,0.))*225.;
      vec2 cell=floor(stars);
      vec2 spark=vec2(fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.55),fract(sin(dot(cell,vec2(89.43,27.15)))*29617.31));
      float star=(1.-smoothstep(.025,.17,length(fract(stars)-spark))) * step(.96,spark.x);
      col+=vec3(.72,.84,1.)*(moonlight+star*.60)*smoothstep(.01,.16,h)*(1.-uDay)*(1.-uStorm);
      vec2 uv=d.xz/(h+.12)*.09+vec2(uTime*.00075,uTime*.00021);
      float density=texture2D(uTile,uv).r*.75+texture2D(uTile,uv*2.8).r*.25;
      float c=smoothstep(.49-uStorm*.16,.72-uStorm*.13,density)*smoothstep(.012,.16,h);
      vec3 clouds=mix(vec3(.17,.23,.32),vec3(.99,.93,.82),uDay);
      clouds=mix(clouds,vec3(.99,.57,.36),uDusk*(.25+west*.50));
      clouds=mix(clouds,vec3(.26,.33,.38)*(.5+.5*uDay),uStorm);
      col=mix(col,clouds,c*(.66+uStorm*.25)); col=mix(col,uHorizon,uMist*.45); col+=uFlash*.20;
      gl_FragColor=vec4(col,1.);
    }`
  }));
  sky.renderOrder=-10; sky.frustumCulled=false; scene.add(sky);
  ocean.material.dispose();
  ocean.material=new THREE.ShaderMaterial({uniforms:u,vertexShader:`
    varying vec3 wp; varying vec2 waveUv; uniform float uTime,uStorm;
    void main(){
      wp=position;
      waveUv=position.xz;
      float swell=sin(position.x*.026+position.z*.018+uTime*1.05)*.52;
      float cross=sin(position.z*.071-position.x*.019-uTime*1.42)*.22;
      float chop=sin((position.x+position.z)*.13+uTime*2.5)*.055;
      wp.y+=(swell+cross+chop)*(.48+uStorm*1.25);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(wp,1.);
    }`,fragmentShader:`
    uniform sampler2D uTile; uniform float uTime,uDay,uStorm,uMist; uniform vec3 uHorizon,uSun; varying vec3 wp; varying vec2 waveUv;
    void main(){
      vec2 uv=waveUv*.028;
      float n1=texture2D(uTile,uv*1.7+vec2(uTime*.009,-uTime*.006)).r;
      float n2=texture2D(uTile,uv*3.9+vec2(-uTime*.013,uTime*.011)).g;
      float n3=texture2D(uTile,uv*8.2+vec2(uTime*.021,uTime*.017)).b;
      vec3 norm=normalize(vec3((n1-.5)*.75+(n3-.5)*.28,1.,(n2-.5)*.82));
      vec3 eye=normalize(cameraPosition-wp);
      float fres=pow(1.-max(0.,dot(norm,eye)),3.2);
      float hill=sin(wp.x*.055)*cos(wp.z*.055)*4.5+sin(wp.x*.13+1.2)*sin(wp.z*.11)*1.6+cos((wp.x+wp.z)*.04)*2.2;
      float landHeight=max(0.,1.-pow(length(wp.xz)/88.,2.2))*(11.5+hill)-2.6;
      float depth=max(0.,wp.y-landHeight);
      float shallow=smoothstep(.0,3.4,depth);
      vec3 lagoon=vec3(.055,.57,.52);
      vec3 coastal=vec3(.035,.39,.43);
      vec3 deep=vec3(.012,.105,.19);
      vec3 water=mix(lagoon,coastal,smoothstep(.12,1.7,depth));
      water=mix(water,deep,smoothstep(3.2,13.,depth));
      water*=.42+.58*uDay;
      float caustic=sin(wp.x*1.7+n1*8.+uTime*1.7)*sin(wp.z*1.9+n2*7.-uTime*1.35);
      water+=vec3(.035,.12,.105)*max(0.,caustic)* (1.-smoothstep(.8,4.5,depth))*uDay;
      vec3 skyReflect=mix(uHorizon,vec3(.48,.68,.72),.28);
      vec3 col=mix(water,skyReflect,fres*.74);
      float shoreNoise=(n1*.58+n2*.27+n3*.15);
      float foamBand=1.-smoothstep(.10,.52,depth+(shoreNoise-.5)*.38);
      float foamCrest=smoothstep(.53,.76,shoreNoise)*smoothstep(.2,1.8,depth)*(.22+.20*sin(uTime*2.+wp.x*.2));
      col=mix(col,vec3(.84,.94,.88)*(.54+.46*uDay),clamp(foamBand*.72+foamCrest,0.,.88));
      vec3 halfDir=normalize(uSun+eye);
      float sunSpec=pow(max(dot(norm,halfDir),0.),150.);
      float broadGlitter=pow(max(dot(reflect(-uSun,norm),eye),0.),42.);
      float sparkle=step(.82,shoreNoise)*pow(max(dot(norm,halfDir),0.),95.);
      col+=vec3(1.,.84,.58)*(sunSpec*.95+broadGlitter*.24+sparkle*.12)*(1.-uStorm)*uDay;
      float fog=1.-exp(-length(cameraPosition-wp)*(.0024+uMist*.012+uStorm*.004));
      col=mix(col,uHorizon,fog);
      gl_FragColor=vec4(col,1.);
    }`});
  terrain.material.flatShading=false;
  terrain.material.onBeforeCompile=shader=>{
    shader.uniforms.uSurfaceTile=u.uTile;
    shader.vertexShader='varying vec2 islandUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nislandUv=position.xz;');
    shader.fragmentShader='varying vec2 islandUv;uniform sampler2D uSurfaceTile;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.rgb*=.82+.27*texture2D(uSurfaceTile,islandUv*.09).r+.14*texture2D(uSurfaceTile,islandUv*.37).b;');
  };
  const count=state.isMobile?360:700, vertices=new Float32Array(count*6), ends=new Float32Array(count*2);
  for(let i=0;i<count;i++){
    const p=[(random()-.5)*38,random()*22,(random()-.5)*38];
    vertices.set(p,i*6); vertices.set(p,i*6+3); ends[i*2+1]=1;
  }
  const geo=new THREE.BufferGeometry(); geo.setAttribute('position',new THREE.BufferAttribute(vertices,3));
  geo.setAttribute('tail',new THREE.BufferAttribute(ends,1));
  const drops=new THREE.LineSegments(geo,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,vertexShader:`
    attribute float tail;uniform float uTime;void main(){vec3 p=position;
    p.y=mod(p.y-uTime*16.,22.)-7.+tail*.38;p.x+=p.y*.14;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,fragmentShader:`
    uniform float uStorm;void main(){gl_FragColor=vec4(.70,.82,.87,uStorm*.43);}`}));
  drops.frustumCulled=false; scene.add(drops);
  const dayColor=new THREE.Color(0xaed6dc), dawnColor=new THREE.Color(0xedb996), nightColor=new THREE.Color(0x1a2c43), grey=new THREE.Color(0x788b96);
  let storm=0,mist=0,flash=0,bolt=8;
  return function update(t,dt){
    const intro=state.phase==='intro';
    state.weatherName=intro?'Cyclone':(state.weatherName || (state.isRaining ? 'Rain' : 'Clear'));
    const stormTarget = intro || state.weatherName === 'Storm' ? 1 : state.isRaining ? 0.62 : 0;
    const mistTarget = state.weatherName === 'Cloudy' || state.weatherName === 'Sea mist' ? 0.72 : 0;
    storm=blend(storm,stormTarget,Math.min(1,dt*(intro?2.8:.32)));
    mist=blend(mist,mistTarget,Math.min(1,dt*.20));
    // Stretch sunset from late afternoon into blue hour, then let the moon rise.
    const hour=state.timeOfDay*24;
    const angle=hour<6 ? Math.PI+(hour+4.5)/10.5*Math.PI :
      hour<19.5 ? (hour-6)/13.5*Math.PI : Math.PI+(hour-19.5)/10.5*Math.PI;
    const altitude=intro?-.18:Math.sin(angle), day=THREE.MathUtils.smoothstep(altitude,-.39,.45);
    const dusk=intro?0:THREE.MathUtils.smoothstep(hour,15.3,17.9)*(1-THREE.MathUtils.smoothstep(hour,19.6,21.2))*(1-storm*.88);
    u.uDusk.value=dusk;
    u.uSun.value.set(Math.cos(angle),altitude,.23).normalize();
    u.uHorizon.value.copy(nightColor).lerp(dawnColor,THREE.MathUtils.smoothstep(altitude,-.20,.05)).lerp(dayColor,THREE.MathUtils.smoothstep(altitude,.05,.46)).lerp(grey,storm*.83);
    u.uHorizon.value.lerp(dawnColor,dusk*.6);
    if(intro)u.uHorizon.value.setHex(0x405666);
    if(state.isRaining || intro){bolt-=dt;if(bolt<=0){flash=.85;bolt=11+random()*14;thunder();}}
    flash=Math.max(0,flash-dt*2.8);
    u.uTime.value=t;u.uStorm.value=storm;u.uMist.value=mist;u.uDay.value=day;u.uFlash.value=flash;
    sky.position.copy(camera.position);drops.visible=storm>.03&&!state.sheltered;drops.position.copy(camera.position);
    scene.background.copy(u.uHorizon.value);scene.fog.color.copy(u.uHorizon.value);
    scene.fog.density=.004+mist*.014+storm*.008;
    sunlight.position.copy(u.uSun.value).multiplyScalar(100);
    sunlight.intensity=(.10+day*1.12)*(1.-storm*.67);
    sunlight.color.setHex(dusk>.3?0xffb16e:altitude<.35?0xffc998:0xffefcc);
    fill.intensity=.39+day*.49+flash*.85;
    fill.color.setHex(0xc1deed);fill.groundColor.setHex(0x718168);
  };
}
