const prefix='yixu-public-trial-v1:';
export const store={
  getItem:key=>localStorage.getItem(prefix+key),
  setItem:(key,value)=>localStorage.setItem(prefix+key,value),
  removeItem:key=>localStorage.removeItem(prefix+key),
  reset:()=>Object.keys(localStorage).filter(k=>k.startsWith(prefix)).forEach(k=>localStorage.removeItem(k))
};
