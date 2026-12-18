export type Crop={id:string,n:string,photo:string,u:string,p:number,w:number[],first:number,last:number,peak:number,kind?:string,word?:[string,string]}
export type Inquiry={id:number|string,kind:'weekly'|'idea'|'tray'|'confirm',mix?:string,varieties?:string[],only?:boolean,months?:string[],name:string,from?:number,to?:number,amount?:number,crop?:string,note:string,reply?:string,service?:number|null}
export type Change={before?:Inquiry,after?:Inquiry}
export type Receipt={id:number,changes:Change[],subject:string,lines:string[]}
