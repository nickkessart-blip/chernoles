export type GameSound='click'|'attack'|'spell'|'heal'|'impact';
export interface GameAudio{play(sound:GameSound):void;isEnabled():boolean;}

export function createGameAudio(button:HTMLButtonElement):GameAudio{
  let context:AudioContext|undefined,master:GainNode|undefined;
  let musicSource:AudioBufferSourceNode|undefined,musicGain:GainNode|undefined,enabled=false;
  function getContext():AudioContext{
    if(!context){context=new AudioContext();master=context.createGain();master.gain.value=.78;master.connect(context.destination);}
    return context;
  }
  function buildForestTheme(ctx:AudioContext):AudioBuffer{
    const sampleRate=ctx.sampleRate,duration=32,length=Math.floor(sampleRate*duration);
    const buffer=ctx.createBuffer(2,length,sampleRate),left=buffer.getChannelData(0),right=buffer.getChannelData(1);
    const roots=[55,49,65.41,58.27],notes=[[0,440],[3.1,523.25],[6.4,392],[9.2,493.88],[12.4,587.33],[15.4,440],[18.6,523.25],[22,392],[25.2,493.88],[28.3,349.23]];
    let noiseState=0x5c41a7,wind=0;
    const random=()=>{noiseState=(noiseState*1664525+1013904223)>>>0;return noiseState/0x100000000;};
    for(let i=0;i<length;i++){
      const t=i/sampleRate,root=roots[Math.floor(t/8)%roots.length],fade=Math.min(1,t/1.5,(duration-t)/1.5),pulse=.78+.22*Math.sin(t*.23);
      let pad=Math.sin(2*Math.PI*root*t)*.038+Math.sin(2*Math.PI*(root*1.5)*t+.4)*.018;
      pad+=Math.sin(2*Math.PI*(root*2)*t+1.2)*.009+Math.sin(2*Math.PI*(root*.5)*t)*.012;
      let bells=0;
      for(const note of notes){const age=t-note[0];if(age>=0&&age<2.8){const envelope=Math.exp(-age*2.25)*(1-Math.exp(-age*24));bells+=(Math.sin(2*Math.PI*note[1]*age)+.22*Math.sin(2*Math.PI*note[1]*2.01*age))*envelope*.017;}}
      wind=wind*.997+(random()-.5)*.003;
      const sample=(pad*pulse+bells+wind*.095+Math.sin(2*Math.PI*(.11*t+Math.sin(t*.07)*.02))*.003)*fade;
      left[i]=sample;right[i]=sample*.985+Math.sin(2*Math.PI*.07*t)*.0009;
    }
    return buffer;
  }
  function startMusic():void{
    const ctx=getContext(),source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
    source.buffer=buildForestTheme(ctx);source.loop=true;filter.type='lowpass';filter.frequency.value=1650;filter.Q.value=.3;
    gain.gain.setValueAtTime(.0001,ctx.currentTime);gain.gain.linearRampToValueAtTime(.2,ctx.currentTime+2.2);
    source.connect(filter);filter.connect(gain);gain.connect(master!);source.start();musicSource=source;musicGain=gain;
  }
  async function toggle():Promise<void>{
    try{
      const ctx=getContext();if(ctx.state==='suspended')await ctx.resume();enabled=!enabled;
      if(enabled)startMusic();
      else if(musicSource){musicGain?.gain.setTargetAtTime(.0001,ctx.currentTime,.08);musicSource.stop(ctx.currentTime+.45);musicSource=undefined;musicGain=undefined;}
      button.textContent=enabled?'ЗВУК · ВКЛ':'ЗВУК · ВЫКЛ';button.setAttribute('aria-pressed',String(enabled));button.classList.toggle('is-active',enabled);
    }catch{enabled=false;button.textContent='ЗВУК · НЕДОСТУПЕН';button.disabled=true;button.setAttribute('aria-pressed','false');}
  }
  button.addEventListener('click',()=>{void toggle();});
  function play(sound:GameSound):void{
    if(!enabled||!context||!master)return;
    const now=context.currentTime,config:Record<GameSound,{from:number;to:number;duration:number;volume:number;type:OscillatorType}>={
      click:{from:620,to:420,duration:.075,volume:.035,type:'sine'},
      attack:{from:185,to:92,duration:.12,volume:.055,type:'triangle'},
      spell:{from:340,to:760,duration:.34,volume:.065,type:'sine'},
      heal:{from:510,to:820,duration:.42,volume:.05,type:'sine'},
      impact:{from:135,to:68,duration:.11,volume:.045,type:'triangle'}
    };
    const settings=config[sound],osc=context.createOscillator(),gain=context.createGain();
    osc.type=settings.type;osc.frequency.setValueAtTime(settings.from,now);osc.frequency.exponentialRampToValueAtTime(Math.max(40,settings.to),now+settings.duration);
    gain.gain.setValueAtTime(.0001,now);gain.gain.linearRampToValueAtTime(settings.volume,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+settings.duration);
    osc.connect(gain);gain.connect(master);osc.start(now);osc.stop(now+settings.duration+.03);
  }
  button.textContent='ЗВУК · ВЫКЛ';button.setAttribute('aria-pressed','false');
  return {play,isEnabled:()=>enabled};
}