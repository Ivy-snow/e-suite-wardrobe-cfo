const number = value => Number.isFinite(Number(value)) ? Number(value) : null;

/** Converts voluntary measurements into an explainable visual avatar preset. Not a health or size assessment. */
export function deriveAvatarProfile(snapshot = {}, profile = {}) {
  const height = number(snapshot.height ?? profile?.fields?.height?.value);
  const chest = number(snapshot.chest);
  const waist = number(snapshot.waist);
  const hip = number(snapshot.hip);
  const fit = String(profile?.fields?.fit?.value || '合身');
  const heightBand = height === null ? { id: 'standard', label: '标准身高比例' }
    : height < 158 ? { id: 'petite', label: '娇小身高比例' }
      : height >= 170 ? { id: 'tall', label: '高挑身高比例' } : { id: 'standard', label: '标准身高比例' };
  let silhouette = { id: 'balanced', label: '均衡轮廓', description: '上下身量感较均衡，保持自然比例。' };
  if ([chest, waist, hip].every(value => value !== null)) {
    const bustHipGap = chest - hip;
    const waistRatio = waist / Math.max(chest, hip);
    if (Math.abs(bustHipGap) <= 5 && waistRatio <= 0.76) silhouette = { id: 'defined-waist', label: '腰线清晰轮廓', description: '上下身量感接近，腰线相对清晰。' };
    else if (hip - chest >= 6) silhouette = { id: 'lower-balanced', label: '下装量感轮廓', description: '下半身量感相对更明显，保持肩部与下装的自然平衡。' };
    else if (chest - hip >= 6) silhouette = { id: 'upper-balanced', label: '上身量感轮廓', description: '上半身量感相对更明显，保持上下身自然平衡。' };
  }
  const hasMeasurements = [height, chest, waist, hip].some(value => value !== null);
  const prompt = hasMeasurements ? `AI 默认模特采用${heightBand.label}、${silhouette.label}，${fit}版型偏好；保持自然、真实的人体比例，不夸张修饰身形。` : 'AI 默认模特采用自然、均衡的人体比例与合身版型。';
  return { version: 1, height, heightBand, silhouette, fit, hasMeasurements, prompt };
}
