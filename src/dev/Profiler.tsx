import { Profiler, memo, useState, type ComponentType, type ProfilerOnRenderCallback } from "react";
const enabled = import.meta.env.DEV && typeof window !== "undefined" && new URLSearchParams(location.search).has("profile");
let recording = false, started = 0, frame = 0, previous = 0;
let frames: number[] = [], longTasks: number[] = [], drops: number[] = [];
let observer: PerformanceObserver | undefined;
let commits = new Map<string, { commits: number; totalMs: number; maxMs: number }>();
const render: ProfilerOnRenderCallback = (id, _phase, duration, _base, start, end) => {
  if (!recording) return;
  const entry = commits.get(id) || {commits:0,totalMs:0,maxMs:0};
  entry.commits++; entry.totalMs += duration; entry.maxMs = Math.max(entry.maxMs,duration);
  commits.set(id,entry);
  performance.measure(`React: ${id}`, {start, end});
};
export function profileComponent<P extends object>(name: string, Component: ComponentType<P>): ComponentType<P> {
  // Memoized so heavy panels skip re-rendering when their props are unchanged.
  if (!enabled) return memo(Component) as unknown as ComponentType<P>;
  const Profiled = (props: P) => <Profiler id={name} onRender={render}><Component {...props}/></Profiler>;
  Profiled.displayName = `Profiled(${name})`;
  return memo(Profiled) as unknown as ComponentType<P>;
}
function sample(time: number) {
  if (!recording) return;
  if (previous) frames.push(time - previous);
  previous = time;
  frame = requestAnimationFrame(sample);
}
function drop() {
  if (!recording) return;
  const start = performance.now();
  requestAnimationFrame(() => { if(recording) drops.push(performance.now()-start); });
}
function begin() {
  recording=true; started=performance.now(); previous=0;
  frames=[];longTasks=[];drops=[];commits=new Map();
  observer = new PerformanceObserver(list => longTasks.push(...list.getEntries().map(e=>e.duration)));
  observer.observe({type:"longtask",buffered:false});
  window.addEventListener("drop",drop,true);
  frame=requestAnimationFrame(sample);
  performance.mark("Aftermove capture start");
}
const percentile = (values:number[], p:number) => values.length ? [...values].sort((a,b)=>a-b)[Math.floor((values.length-1)*p)] : 0;
function finish() {
  recording=false; cancelAnimationFrame(frame);
  longTasks.push(...(observer?.takeRecords() || []).map(e=>e.duration)); observer?.disconnect();
  window.removeEventListener("drop",drop,true);
  performance.mark("Aftermove capture end");
  return {
    seconds:(performance.now()-started)/1000,
    crossOriginIsolated:globalThis.crossOriginIsolated,
    hardwareConcurrency:navigator.hardwareConcurrency,
    frames:frames.length, medianFrameMs:percentile(frames,.5), p95FrameMs:percentile(frames,.95),
    framesOver25ms:frames.filter(ms=>ms>25).length,
    longTasks:longTasks.length, maxLongTaskMs:Math.max(0,...longTasks),
    dropToNextFrameMs:drops,
    react:Object.fromEntries([...commits].map(([name,value])=>[name,{...value,meanMs:value.totalMs/value.commits}])),
  };
}
export function ProfilerPanel() {
  const [active,setActive]=useState(false),[report,setReport]=useState<ReturnType<typeof finish>>();
  if (!enabled) return null;
  return <aside aria-label="Development performance capture" style={{position:"fixed",left:80,bottom:8,zIndex:2000,padding:8,background:"#1a1d21",border:"1px solid #61764b",borderRadius:8,maxWidth:540,maxHeight:"75vh",overflow:"auto",fontSize:12}}>
    <button className="secondary" onClick={()=>{if(active)setReport(finish());else{setReport(undefined);begin();}setActive(!active);}}>{active?"Stop performance capture":"Start performance capture"}</button>
    {report && <details><summary>Performance report</summary><pre data-testid="profile-report" style={{whiteSpace:"pre-wrap"}}>{JSON.stringify(report,null,2)}</pre></details>}
  </aside>;
}
