export interface AssetDelivery {url:string;gzip?:string;packed?:string}
// The build injects content-addressed URLs. Unbundled tools keep the original assets.
export const GAME_ASSETS:Record<string,AssetDelivery>={};
export function assetDelivery(path:string):AssetDelivery|undefined{return GAME_ASSETS[path];}
export function gameAssetUrl(path:string):string{return GAME_ASSETS[path]?.url??path;}
