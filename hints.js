'use strict';
// Zoom stops are calibrated to the objects visible in each plate, in the
// coordinates of that plate. Clues have no effect on travel or stamp awards.
const visibleClue = (() => {
  const trails = [
    [[0,'Find the little arch on Italy’s north-west coast.'],[6,'Look inside the brick arch by the water.'],[31,'Follow the flowers through the arch.'],[60,'Look for the gold frame in the shop window on the right.']],
    [[0,'Look for the gold frame in the shop window.'],[2.4,'Find the little boat in the painting.'],[7,'Move closer to the wooden boat.'],[17,'Look for a postcard on the wooden seat.'],[36,'Look at the red stamp on the postcard.']],
    [[0,'Look for the red stamp on the postcard.'],[3.5,'Look inside the red stamp, above the number 15.'],[11,'Follow the books inside the stamp.'],[18,'Look for the gold ornament on the dark blue book.']],
    [[0,'Find the gold ornament on the dark blue book.'],[4.4,'Go through the tiny doorway in the gold ornament.'],[16,'Look at the blue flower just inside the doorway.'],[32,'Follow the centre of the blue flower on the left.']],
    [[0,'Find the centre of the blue flower on the wall.'],[4,'Look for the little arch between the petals.'],[13,'Follow the arch into the courtyard.'],[34,'Look for a hanging lamp above the fountain.']],
    [[0,'Find the hanging lamp above the fountain.'],[2.7,'Look at the brightest opening in the lamp.'],[11,'Follow the small opening in the patterned metal.'],[24,'Look at the camel through the opening.'],[52,'Look for the bright rivet on the camel’s harness.']],
    [[0,'Look for a bright rivet on the camel’s leather harness.'],[5,'Look at the reflection inside the rivet.'],[22,'Follow the reflection to the water below the mountain.'],[41,'Look for a tiny gate on the far shore.']],
    [[0,'Look for the small gate on the far shore.'],[6,'Follow the stone steps through the gate.'],[21,'Look for the red bridge beyond the gate.'],[59,'Look for a drop beneath the bridge’s top rail.']],
    [[0,'Look beneath the top red rail, just right of the bridge’s centre.'],[4,'Find the tiny drop hanging from the red rail.'],[37,'Look at the row of houses reflected in the drop.'],[165,'Look for the lit café window in the orange house.']],
    [[0,'Look for the lit café window in the orange house.'],[4.8,'Look through the window at the round table.'],[16,'Find the open atlas beside the coffee cup.'],[46,'Follow the coast on the right-hand page of the atlas.'],[98,'Find the tiny arch on Italy’s north-west coast.']]
  ];
  const directions = ['arch','painting in the shop window','red stamp on the postcard','blue book','flower','lamp','rivet','gate','drop','window'];
  const inner = ['archway','boat','stamp','gold ornament','centre of the flower','opening','reflection','gate','drop','atlas'];
  function distance(view, point, ratio) {
    return [(point[0]-view.x)*view.z,(point[1]-view.y)*view.z/ratio];
  }
  function inView([x,y]) {return Math.abs(x)<.497 && Math.abs(y)<.497;}
  function redirect([x,y],object) {
    const target=[Math.abs(y)>.35?(y<0?'above':'below'):'',Math.abs(x)>.35?(x<0?'to the left':'to the right'):''].filter(Boolean).join(' and ');
    return 'The '+object+' is '+target+'. Zoom out a little to find it.';
  }
  return (s,m,next,layout) => {
    const track=trails[s.scene];
    const current=distance(s,m.anchor,layout.ratio);
    const onward=distance(next,layout.scenes[next.scene].anchor,layout.ratio);
    // Toward the edge of a visible opening, use the next detail as the target.
    const last=track.at(-1);
    if(s.z>=last[0] && (inView(onward)||inView(current)||Math.max(...current.map(Math.abs))<1.6)) {
      if(!inView(onward))return redirect(onward,directions[next.scene]);
      return last[1];
    }
    if(!inView(current))return redirect(current,s.z>=track[1][0]?inner[s.scene]:directions[s.scene]);
    for(let i=track.length-2;i>0;i--) if(s.z>=track[i][0])return track[i][1];
    return track[0][1];
  };
})();
