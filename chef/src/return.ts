// The calendar keeps the invitation's normal endpoint until the next visit.
// No bearer value goes into local storage or into the short address.
import { kitchenPath, linkId, SHORT } from '../shortcut.js'

const privatePath=/^(\/f\/[a-z0-9][a-z0-9-]{1,31})?\/r\/([A-Za-z0-9_-]{43})\/?$/
const options: RequestInit = {
  credentials:'same-origin', cache:'no-store', mode:'same-origin',
  referrerPolicy:'no-referrer', redirect:'error'
}

async function remembered(url:string) {
  const response=await fetch(url,{...options,headers:{'x-chef-return':'1'}})
  if(response.status===404)return ''
  if(!response.ok)throw Error()
  const {id}=await response.json()
  if(!/^[0-9a-f]{64}$/.test(id))throw Error()
  return id
}

export async function resolveKitchen(path:string) {
  const invite=path.match(privatePath)
  const shortcut=path.match(SHORT)
  if(!invite&&!shortcut)return
  const farm=(invite||shortcut)![1]||''
  const service=farm+'/api/return'
  const alias=shortcut?'/'+shortcut[2]:''
  const key=invite?.[2]
  const id=key?await linkId(key):await remembered(service+alias)
  if(!id)return
  const endpoint=key?farm+'/api/s/'+key:service+alias+'/'+id
  function address(restaurant:string) {
    const name=alias||kitchenPath(restaurant)
    const url=service+name
    const path=farm+name
    return {
      path,
      async saved(){return await remembered(url)===id},
      async remember(){
        if(!key)throw Error()
        const res=await fetch(url,{...options,method:'PUT',headers:{authorization:'Bearer '+key}})
        if(res.status===409)return false
        if(!res.ok||await remembered(url)!==id)throw Error()
        history.replaceState(null,'',path)
        return true
      },
      async forget(){
        const res=await fetch(url+'/'+id,{...options,method:'DELETE'})
        if(!res.ok&&res.status!==404)throw Error()
        location.replace('/')
      }
    }
  }
  return {id,endpoint,address,credentials:(key?'omit':'same-origin') as RequestCredentials}
}
