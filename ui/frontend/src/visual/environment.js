// Cycles emission and cloud relief. The sky is equirectangular and the
// cloud field repeats on both axes. No external requests at runtime.
import stars from '../../../../assets/environment/nebula.webp';
import clouds from '../../../../assets/environment/stratus.webp';
let sky,cloud;
function texture(src){
  const i=new Image();i.src=src;return i;
}
export function emission(){return sky??=texture(stars)}
export function stratus(){return cloud??=texture(clouds)}
