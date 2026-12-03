import {useEffect,useRef,useState} from 'react';
import type {Job,JobMessage,JobResult} from './jobs.ts';

export function useWorker<R extends JobResult>(){
  const worker=useRef<Worker|null>(null);
  const [result,save]=useState<R|null>(null),[error,fail]=useState(''),[progress,update]=useState<{done:number;total:number}|null>(null);
  useEffect(()=>()=>worker.current?.terminate(),[]);
  function cancel(){worker.current?.terminate();worker.current=null;update(null);}
  function run(job:Job){
    cancel();save(null);fail('');update({done:0,total:1});
    try{
      const instance=new Worker(new URL('./engine.worker.ts',import.meta.url),{type:'module'});
      worker.current=instance;
      instance.onmessage=(e:MessageEvent<JobMessage>)=>{
        if(worker.current!==instance)return;
        if(e.data.type==='progress'){update(e.data);return;}
        if(e.data.type==='result')save(e.data.value as R);
        else fail(e.data.reason);
        cancel();
      };
      instance.onerror=(e)=>{if(worker.current===instance){fail(e.message||'Web Worker không hoạt động. Hãy tải lại trang.');cancel();}};
      instance.postMessage(job);
    }catch(e){fail(e instanceof Error?e.message:'Không thể mở Web Worker.');cancel();}
  }
  return {result,error,progress,run,cancel};
}
