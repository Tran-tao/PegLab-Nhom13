import {fit,monte,sensitivity,type Job,type JobMessage} from './jobs.ts';
self.onmessage=(event:MessageEvent<Job>)=>{
  const publish=(message:JobMessage)=>self.postMessage(message);
  try{
    const job=event.data;
    const progress=(done:number,total:number)=>publish({type:'progress',done,total});
    const value=job.kind==='monte'?monte(job,progress):job.kind==='grid'?sensitivity(job,progress):fit(job,progress);
    publish({type:'result',value});
  }catch(err){publish({type:'error',reason:err instanceof Error?err.message:'Không chạy được mô phỏng.'});}
};
