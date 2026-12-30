const API=import.meta.env.VITE_API_URL||'http://localhost:5000/api';
export async function request(path, options={}) {
  const token=localStorage.getItem('lms_token');
  const res=await fetch(`${API}${path}`,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{ }),...options.headers}});
  if(!res.ok){const e=await res.json().catch(()=>({}));throw new Error(e.message||'Something went wrong');}
  const type=res.headers.get('content-type')||'';
  return type.includes('application/json')?res.json():res.blob();
}
